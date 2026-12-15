<h1 align="center">AI Interview Coach: voice practice for admission and job interviews</h1>

<p align="center">
  <a href="README.md">中文</a> | <b>English</b>
</p>

AI Interview Coach lets you practise an interview by talking with an AI interviewer. At the end, the interviewer becomes a coach and gives spoken feedback. The app also makes a **written report**: a total score, a score for each area with the reasons, the three most important things to improve, feedback on each question, and a better example answer. You can also record the interview and watch it again later.

The app speaks Traditional Chinese (Taiwan). There are two scenarios now:

| Scenario | Interviewer | Length | What happens |
|---|---|---|---|
| Admission oral exam (入學口試) | A professor on the exam panel | 3 or 5 minutes | About one minute of self-introduction, then two or three general questions (not about any one school) |
| Job interview (求職面試) | Manager Shen (an HR manager) | 10, 15 or 20 minutes | Self-introduction, questions about experience, behaviour and situations, and at the end you can ask a question |

## Demo video

<p align="center">
  <a href="https://youtu.be/5sLs4_xVqns"><img src="https://img.youtube.com/vi/5sLs4_xVqns/hqdefault.jpg" alt="AI Interview Coach demo video" width="560"></a>
</p>

The video is about 6 minutes long ([YouTube](https://youtu.be/5sLs4_xVqns), or [docs/videos/ai-interview-coach-demo.mp4](docs/videos/ai-interview-coach-demo.mp4)). The first part shows a full 3-minute admission oral exam (Computer Science): the opening, the self-introduction, follow-up questions, the coach's feedback, the written report, the replay and the progress chart. The student's voice is synthesized. The second part uses animation and English narration (with subtitles) to explain the system parts, how one interview runs, how the report is scored, the camera check, and where the data is kept.

## Main features

| Feature | What it does |
|---|---|
| No login | Open the page, choose a scenario and start |
| Live voice interview | Gemini Live plays the interviewer. It opens the interview, asks follow-up questions and keeps time |
| Time control | A countdown is shown. Near the end, the interviewer closes after your current answer. 30 seconds after the time is up, it closes anyway |
| End early | Press "結束面試" (End interview). The interviewer gives the feedback first, then you leave |
| Written report | Each item gets a score from 1 to 5 with the reason, plus feedback and an example answer for each question |
| Rule-based scores | Speaking speed, filler words and the length of the self-introduction are scored by fixed rules, so the result is the same every time |
| Camera feedback | With the camera on, the browser checks where you look, how steady you sit, and the light and framing. No image leaves your computer, and the app never comments on how you look |
| Replay | Records your camera, your voice and the interviewer's voice. Click a time in the transcript to jump to that part of the video |
| Progress | The start page shows a line chart of your total scores, and you can export all scores as a CSV file |
| Your data stays on your device | Recordings, transcripts and reports are saved in your browser. You can download or delete them at any time |

## Screens

These screens show a mock student who practises the admission oral exam for Computer Science (資訊工程). The student's voice was made with text-to-speech.

**① Start page**: choose the scenario, type the subject you want to study (or the job you apply for), choose the length, and choose whether to turn on the camera and record the interview.

![Start page](docs/images/01-home.png)

**② During the interview**: the bars in the middle move when the interviewer speaks. At the top you see the time left and "錄影中" (recording). For the first minute or so, a tip says the self-introduction should take about one minute. At the bottom you can turn the microphone and camera on or off, or press "結束面試" (End interview).

![During the interview](docs/images/02-interview.png)

**③ End of the interview**: after the spoken feedback, the page asks you to press "查看紀錄" (View record).

![End of the interview](docs/images/03-done.png)

**④ Report**: the total score and level, and a score for each area. Open an area to see the score and the reason for each item. Items marked "依數據計分" (scored from data) are scored by fixed rules. Below are two strengths and the three most important things to improve.

![Report](docs/images/04-report.png)

**⑤ Feedback on each question**: a summary of the answer, a score, what was good, what to improve, and a rewritten example answer. The example only uses experiences the student talked about; it does not make up new ones.

![Feedback on each question](docs/images/05-feedback.png)

**⑥ Progress**: back on the start page, you see how your total score changed and a list of your practice sessions. "匯出成績（CSV）" exports the scores for Excel.

![Progress](docs/images/06-progress.png)

At the top of the report page is the recording (if you chose to record), and at the bottom is the full transcript. Click the time before a line of the transcript and the video jumps there. You can also download the report, the video and the transcript.

## How it works

```mermaid
flowchart LR
    B["Browser<br/>microphone, camera"] <-->|voice and video| LK["LiveKit Cloud"]
    LK <--> A["AI interviewer<br/>agent/agent.py"]
    A <-->|live voice| G["Gemini Live<br/>gemini-3.1-flash-live-preview"]
    B -->|transcript after the interview| R["Report API<br/>/api/report"]
    R -->|score against the rubric| GT["Gemini text model"]
    B -. recordings, transcripts, reports<br/>stay in the browser .-> DB[("IndexedDB")]
```

1. On the start page you choose the scenario and settings. The page gets an access token from its own server; the settings are written into the token.
2. The browser and the AI interviewer join the same room on LiveKit Cloud. The AI interviewer reads the settings and runs the interview with Gemini Live. It opens the interview, keeps time and closes it.
3. During the interview, the browser measures how long you speak. If the camera is on, it also checks one frame per second with MediaPipe.
4. After the interview, the browser sends the transcript to the report API. A Gemini text model scores the items that need judgement. The measured items are scored by code, and the total is calculated.

### How scores are given

| Scenario | Areas and weights |
|---|---|
| Admission oral exam | Self-introduction 30%, answers 40%, delivery 20%, camera 10% |
| Job interview | Answers 50%, delivery 25%, interaction 10%, camera 15% |

- **Items that need judgement**, for example whether the answer fits the question: a Gemini text model gives 1 to 5 points, using a written description of 1, 3 and 5 points for each item, and writes the reason. A question that the student did not answer gets a low score.
- **Items that can be measured**: speaking speed, filler words and the length of the self-introduction. Code scores them with fixed rules. Speaking time is measured in the browser from the microphone volume.
- **Camera items**: eye direction, steady posture, and light and framing. With the camera on, the browser checks one frame per second with MediaPipe Face Landmarker. It counts how often a face is in the picture, how often the face points at the camera (turned less than about 20 degrees), the framing, head movement and brightness, and scores them with fixed rules. Only these numbers are kept, never the images.
- If the camera was off (or on for less than 20 seconds), the camera area is left out and the other areas are scaled to 100 points.
- The scores are for practice only. They do not predict a real exam or interview result.

The full rubric and the design notes are in [docs/面試教練系統規劃書.md](docs/面試教練系統規劃書.md) (Chinese).

## Where your data is kept

- **Recordings, transcripts and reports are saved only in your own browser** (IndexedDB). They are not uploaded to a server. You cannot see them on another device, and they are gone if you clear the browser data, so the report page has download buttons.
- Recording is off by default; you turn it on yourself. You can delete only the video and keep the transcript, or delete the whole record.
- The server does not keep anything. But during the interview your voice and video go through LiveKit Cloud to Google Gemini, and the transcript is sent to Gemini for the report.

## Install and run

### What you need

| Item | Notes |
|---|---|
| A [LiveKit Cloud](https://cloud.livekit.io) account | The free plan is enough. After you create a project, you get `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` |
| A [Google Gemini API key](https://aistudio.google.com/apikey) | Used for the interview (Gemini Live) and for the report |
| Python 3.11 or newer and [uv](https://docs.astral.sh/uv/) | Runs the AI interviewer |
| Node.js 18 or newer and [pnpm](https://pnpm.io) | Runs the web app |
| [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/) (optional) | Gives a public address so people on other computers can practise. On Windows, install it with `winget install Cloudflare.cloudflared`. No account is needed |

### Steps

**1. Get the code**

```bash
git clone https://github.com/dr-chenglung/ai-interview-coach.git
cd ai-interview-coach
```

**2. Install the AI interviewer**

```bash
cd agent
uv sync
cp .env.example .env.local      # on Windows: copy .env.example .env.local
```

Open `agent/.env.local` and fill in the three LiveKit settings and `GOOGLE_API_KEY`.

**3. Install the web app**

```bash
cd ../frontend
pnpm install
cp .env.example .env.local      # on Windows: copy .env.example .env.local
```

Open `frontend/.env.local` and fill in the same three LiveKit settings and `GOOGLE_API_KEY`. Keep `AGENT_NAME=interview-coach`.

After `pnpm install`, the script `scripts/setup-mediapipe.mjs` runs by itself. It copies the MediaPipe WASM files to `public/mediapipe/` and downloads the face model (about 3.7 MB). These files are not kept in git.

**4. Start**

On Windows, run these in the top folder of the project:

```powershell
.\start.bat           # AI interviewer + web app + public address
.\start.bat -Local    # this computer only: http://localhost:3000
.\stop.bat            # stop everything
```

The public address is a Cloudflare quick tunnel (`https://xxxx.trycloudflare.com`). It is different every time. It is shown in the window and copied to the clipboard. Browsers only allow the microphone and camera on HTTPS addresses or on localhost, so other people must use the public address. Anyone with the address can use the app, so run `stop.bat` when you finish.

On other systems, open two terminals and run:

```bash
cd agent && uv run agent.py dev      # AI interviewer
cd frontend && pnpm dev              # web app
```

## Settings

| Setting | Where | Notes |
|---|---|---|
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | both `.env.local` files | Your LiveKit Cloud project |
| `GOOGLE_API_KEY` | both `.env.local` files | Your Gemini key |
| `AGENT_NAME` | `frontend/.env.local` | Always `interview-coach`, so only this AI interviewer joins the room |
| `REPORT_MODEL` | `frontend/.env.local` (optional) | The model for the report. The default is `gemini-3.5-flash`. When it is busy, the app tries `gemini-3-flash-preview`, then `gemini-3.5-flash-lite` |

### Add a scenario

1. In `agent/scenarios.py`, add a `Scenario` subclass and an entry in `SCENARIOS` with the interviewer's role, the steps and the question types.
2. In `frontend/lib/scenarios.ts`, add the same key and length options to `SCENARIOS`.
3. In `frontend/app/api/connection-details/route.ts`, add the allowed lengths to `sanitizeSettings`.
4. In `frontend/lib/report.ts`, add the rubric for the scenario to `RUBRICS`.

## Folder contents

| File | What it does |
|---|---|
| `agent/agent.py` | The AI interviewer: reads the settings, opens, keeps time, closes, ends early (RPC `end_interview`), and reports its phase in its participant metadata |
| `agent/scenarios.py` | The scenarios: interviewer role, steps, question types, lengths, how to give feedback |
| `frontend/app/api/connection-details/route.ts` | Makes the access token and puts the settings in the participant metadata |
| `frontend/app/api/report/route.ts` | Report API: asks Gemini to score against the rubric and write feedback (nothing is stored) |
| `frontend/components/app/welcome-view.tsx` | Start page: scenario, settings, progress chart, practice records |
| `frontend/components/app/session-view.tsx` | Interview screen: countdown, recording sign, end button |
| `frontend/components/app/review-view.tsx` | Report page: recording, report, transcript, download, delete |
| `frontend/components/app/report-panel.tsx` | The report |
| `frontend/components/app/progress-chart.tsx` | The progress line chart |
| `frontend/lib/report.ts` | Rubric, rules for the measured items, total score |
| `frontend/lib/speech-meter.ts` | Measures speaking time and self-introduction length in the browser |
| `frontend/lib/camera-analyzer.ts` | Checks camera frames with MediaPipe in the browser and keeps only the numbers |
| `frontend/lib/interview-recorder.ts` | Records in the browser (camera plus both voices) |
| `frontend/lib/practice-store.ts` | Saves practice records (IndexedDB) and exports scores |
| `frontend/lib/transcript-text.ts` | Cleans the transcript: removes extra spaces and converts to Taiwan Traditional Chinese |
| `docs/videos/ai-interview-coach-demo.mp4` | Demo video (the same as on YouTube) |
| `docs/面試教練系統規劃書.md` | Plan (Chinese): rubric, design notes, how to compare AI scores with human scores |

## Known limits

- **Wait until the interviewer finishes**: so that the feedback is never cut off, the interviewer cannot be interrupted. Anything you say while it speaks is ignored and is not in the transcript. A pause of 1.2 seconds ends your answer.
- **Other agents in the same LiveKit project**: this app asks for its agent by name (`interview-coach`). If another agent with automatic dispatch runs in the same LiveKit Cloud project, it also joins the interview room, and two AIs talk at the same time. A separate LiveKit project for this app is best.
- **Gemini 3.1 Live does not support `generate_reply`**: the app sends a short text prompt to the model instead, to open and close the interview (`prompt_model` in `agent.py`). This uses an internal method of the LiveKit Gemini plugin, so check it again after you update `livekit-plugins-google`.
- **The score limits are a first guess**: for example, "facing the camera" means turned less than 20 degrees, and the best speaking speed is 180 to 260 characters per minute. Before real use, compare the AI scores with teachers' or HR scores (see section 12 of the plan) and adjust them.
- **Speaking time comes from the volume**: in a noisy room the speaking time can be too high. Speech recognition can also miss filler words such as "嗯".
- Recording on iPhone Safari has not been tested yet.

## Credits and license

- This project is released under the MIT License. See [LICENSE](LICENSE).
- This project is based on the LiveKit example [gemini-live-quickstart](https://github.com/livekit-examples/gemini-live-quickstart), which also uses the MIT License. The original license is in [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
- The live voice interview uses the [Google Gemini Live API](https://ai.google.dev/gemini-api/docs/live), and the live audio and video use [LiveKit](https://livekit.io).
- The camera check uses [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker).
- Simplified-to-Traditional conversion of the transcript uses [opencc-js](https://github.com/nk2028/opencc-js).
