"""AI interview coach: a LiveKit agent that runs one practice interview.

The person picks a scenario on the start page (an admission oral exam or a job
interview), the field or job, and the length. Those settings arrive as the
participant's metadata. This agent then:

1. plays the interviewer with Gemini Live (voice in, voice out; it also sees
   the camera if the person turns it on),
2. keeps time: near the end it closes after the person's current answer, and
   at the hard limit it closes anyway,
3. lets the person end early (RPC "end_interview" from the page), and
4. tells the page what is happening through its own participant METADATA
   (JSON: phase = interview | feedback | done, deadline = end time in epoch
   ms). The page measures the person's speaking time itself. Not attributes: AgentSession rewrites the agent's attributes with
   lk.agent.state on every state change, which would wipe a custom key.

Nothing is stored here. The page keeps the transcript and the optional
recording in the person's own browser.
"""

import asyncio
import json
import logging
import re
import time

from dotenv import load_dotenv
from livekit import agents, rtc
from livekit.agents import Agent, AgentServer, AgentSession, room_io
from google.genai import types as gtypes
from livekit.plugins import google

from scenarios import END_NOW_REPLY, TIME_UP_REPLY, parse_settings

load_dotenv(".env.local")

logger = logging.getLogger("interview-coach")

AGENT_NAME = "interview-coach"
MODEL = "gemini-3.1-flash-live-preview"

# Start closing this many seconds before the time is up: after the person's
# current answer, the interviewer wraps up instead of asking a new question.
WRAP_UP_LEAD_S = 45
# If the interview is still going this long after the time is up, close anyway.
HARD_STOP_GRACE_S = 30
# What the interviewer says right before its feedback (see scenarios.py):
# "今天的口試到這裡", "今天的面試就到這邊", ... "到這裡" alone is not enough,
# because a greeting such as "歡迎你來到這裡" contains it.
CLOSING_PHRASE = re.compile(r"(今天|口試|面試)[^，。！？,.!?]{0,6}到這[裡邊]")
# When closing on our own, the model may be starting its own answer to the
# person's last turn (sometimes its own closing). That answer is cut so the
# feedback is not given twice: after an answer, cut the next reply (waiting up
# to REPLY_WAIT_S for it); otherwise cut what starts within CUT_WINDOW_S.
REPLY_WAIT_S = 8.0
CUT_WINDOW_S = 3.0
# Sometimes Gemini answers the opening prompt with a transcript only and no
# audio. Its text then arrives within GREETING_MIN_S seconds (a spoken greeting
# is added only after it has played), and the opening is asked for again.
GREETING_MIN_S = 2.0
GREETING_WAIT_S = 8.0
GREETING_TRIES = 4
GREETING_RETRY_DELAY_S = 1.5

WRAP_UP_REPLY = (
    "對方剛回答完，而且時間快到了。不要再問新的問題，簡短回應對方的回答一句，"
    "說今天到這裡，然後切換成教練的身分給總評。"
)

server = AgentServer()


def prompt_model(session: AgentSession, text: str) -> None:
    """Ask the interviewer to say something now.

    gemini-3.1-flash-live-preview does not support generate_reply (the plugin
    ignores it), but it answers text sent as realtime input. The text is marked
    as a platform note so the model does not treat it as the person's words
    (see scenarios.COMMON_RULES).
    """
    note = f"系統提示：{text}"
    rt = session.current_agent.realtime_llm_session
    send = getattr(rt, "_send_client_event", None)
    if MODEL.startswith("gemini-3.1") and send is not None:
        send(gtypes.LiveClientRealtimeInput(text=note))
    else:
        session.generate_reply(instructions=text)


@server.rtc_session(agent_name=AGENT_NAME)
async def entrypoint(ctx: agents.JobContext):
    await ctx.connect()
    participant = await ctx.wait_for_participant()
    scenario, field, minutes = parse_settings(participant.metadata)
    logger.info("start %s, field=%s, minutes=%d", scenario.key, field, minutes)

    session = AgentSession(
        llm=google.realtime.RealtimeModel(
            model=MODEL,
            voice=scenario.voice,
            realtime_input_config=gtypes.RealtimeInputConfig(
                # The person's voice does not cut the interviewer off, so a
                # "thank you" cannot stop the closing feedback halfway.
                activity_handling=gtypes.ActivityHandling.NO_INTERRUPTION,
                # Students pause to think; wait a little longer before taking
                # a pause as the end of the answer.
                automatic_activity_detection=gtypes.AutomaticActivityDetection(
                    silence_duration_ms=1200,
                ),
            ),
        ),
    )
    await session.start(
        room=ctx.room,
        agent=Agent(instructions=scenario.instructions(field, minutes)),
        room_options=room_io.RoomOptions(video_input=True),
    )

    local = ctx.room.local_participant
    state = {
        "closing": False,
        "user_speaking": False,
        "agent_speaking": False,
        "phase": "interview",
    }
    closing_spoken = asyncio.Event()
    deadline = time.time() + minutes * 60

    async def set_phase(phase: str | None = None) -> None:
        if phase:
            state["phase"] = phase
        await local.set_metadata(
            json.dumps(
                {
                    "phase": state["phase"],
                    "deadline": int(deadline * 1000),
                }
            )
        )

    async def close(reply: str, interrupt: bool, expect_reply: bool = False) -> None:
        """Stop asking questions and give the closing feedback (once).

        expect_reply: the person has just finished a turn, so the model is
        about to answer it by itself; that answer is cut before the prompt.
        """
        if state["closing"]:
            return
        state["closing"] = True
        logger.info("closing: interrupt=%s", interrupt)
        await set_phase("feedback")
        # Stop listening during the feedback, so a "thank you" or background
        # noise cannot cut it off.
        session.input.set_audio_enabled(False)
        if interrupt:
            # The model answers the person's last turn by itself, and that
            # reply may only start a moment after this point (it can even be
            # its own closing). Cut the current speech and the speech that
            # starts next, so the feedback is given once, in reply to the
            # prompt below.
            state["cutting"] = True
            session.interrupt(force=True)
            if expect_reply:
                first: asyncio.Future = asyncio.get_running_loop().create_future()
                state["first_reply"] = first
                try:
                    await asyncio.wait_for(first, timeout=REPLY_WAIT_S)
                except asyncio.TimeoutError:
                    pass
            else:
                await asyncio.sleep(CUT_WINDOW_S)
            state["cutting"] = False
        feedback: asyncio.Future = asyncio.get_running_loop().create_future()
        state["feedback"] = feedback
        prompt_model(session, reply)
        try:
            handle = await asyncio.wait_for(feedback, timeout=30)
            await asyncio.wait_for(handle.wait_for_playout(), timeout=150)
        except asyncio.TimeoutError:
            logger.warning("closing feedback did not finish in time")
        await set_phase("done")

    @session.on("speech_created")
    def _on_speech(ev) -> None:
        if state.get("cutting"):
            logger.info("cut a reply that started while closing")
            ev.speech_handle.interrupt(force=True)
            first = state.get("first_reply")
            if first is not None and not first.done():
                first.set_result(None)
            return
        feedback = state.get("feedback")
        if feedback is not None and not feedback.done():
            feedback.set_result(ev.speech_handle)

    async def finish() -> None:
        """Wait until the feedback has been spoken, then stop listening."""
        if not closing_spoken.is_set():
            try:
                await asyncio.wait_for(closing_spoken.wait(), timeout=150)
            except asyncio.TimeoutError:
                logger.warning("closing feedback did not finish in time")
        await set_phase("done")

    @session.on("user_state_changed")
    def _on_user_state(ev) -> None:
        state["user_speaking"] = ev.new_state == "speaking"
        # In the last WRAP_UP_LEAD_S seconds, close right after an answer.
        # Gemini sometimes reports the end of the answer late, when the
        # interviewer is already replying (often with its own closing); then
        # leave that reply alone. The hard stop still ends the interview.
        if (
            ev.old_state == "speaking"
            and ev.new_state != "speaking"
            and time.time() >= deadline - WRAP_UP_LEAD_S
            and not state["agent_speaking"]
        ):
            asyncio.create_task(close(WRAP_UP_REPLY, interrupt=True, expect_reply=True))

    @session.on("agent_state_changed")
    def _on_agent_state(ev) -> None:
        state["agent_speaking"] = ev.new_state == "speaking"
        if state["closing"] and ev.old_state == "speaking" and ev.new_state != "speaking":
            closing_spoken.set()

    @session.on("conversation_item_added")
    def _on_item(ev) -> None:
        # The interviewer may finish on its own before the time is up. Its
        # closing turn matches CLOSING_PHRASE and then gives the feedback.
        item = ev.item
        if getattr(item, "role", None) != "assistant":
            return
        greeting = state.get("greeting_item")
        if greeting is not None and not greeting.done():
            greeting.set_result(None)
        if state["closing"]:
            return
        text = getattr(item, "text_content", None) or ""
        if CLOSING_PHRASE.search(text):
            state["closing"] = True
            logger.info("the interviewer closed by itself")
            session.input.set_audio_enabled(False)
            if not state["agent_speaking"]:
                closing_spoken.set()
            asyncio.create_task(set_phase("feedback"))
            asyncio.create_task(finish())

    async def end_interview(_data: rtc.RpcInvocationData) -> str:
        asyncio.create_task(close(END_NOW_REPLY, interrupt=True))
        return "ok"

    local.register_rpc_method("end_interview", end_interview)

    async def hard_stop() -> None:
        await asyncio.sleep(max(0.0, deadline + HARD_STOP_GRACE_S - time.time()))
        # Let the person finish the sentence they are saying (up to 20 s),
        # and the interviewer finish what it is saying: it may be its own
        # closing feedback (up to 90 s).
        waited = 0.0
        while not state["closing"] and waited < 90:
            if state["user_speaking"] and waited < 20:
                pass
            elif not state["agent_speaking"]:
                break
            await asyncio.sleep(0.5)
            waited += 0.5
        await close(TIME_UP_REPLY, interrupt=True)

    stopper = asyncio.create_task(hard_stop())

    async def greet(opening: str) -> None:
        """Ask for the opening line, again if no speech starts (a few times).

        Sometimes Gemini answers the prompt with a transcript but no audio,
        so the person would hear nothing.
        """
        for attempt in range(GREETING_TRIES):
            item: asyncio.Future = asyncio.get_running_loop().create_future()
            state["greeting_item"] = item
            sent = time.time()
            prompt_model(session, opening)
            try:
                await asyncio.wait_for(item, timeout=GREETING_WAIT_S)
            except asyncio.TimeoutError:
                return  # still speaking (or the person started): fine
            finally:
                state["greeting_item"] = None
            # The reply's text is added after its audio has played. Text
            # that arrives almost at once came without audio.
            if time.time() - sent >= GREETING_MIN_S:
                return
            logger.warning("no spoken greeting (try %d), asking again", attempt + 1)
            await asyncio.sleep(GREETING_RETRY_DELAY_S)

    ctx.add_shutdown_callback(lambda: _cancel(stopper))

    await set_phase("interview")
    await greet(scenario.opening(field, minutes))


async def _cancel(task: asyncio.Task) -> None:
    task.cancel()


if __name__ == "__main__":
    agents.cli.run_app(server)
