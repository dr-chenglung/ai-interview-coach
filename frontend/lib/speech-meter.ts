/**
 * Measures, in the browser, how long the person speaks during the interview.
 *
 * - Speaking time: the microphone level is checked every 100 ms; a frame
 *   counts as speech when it is clearly above the background noise. Short
 *   pauses (under 0.4 s) inside a sentence still count as speaking.
 * - Self-introduction: from the person's first speech until the interviewer
 *   starts speaking again (the agent reports this in its lk.agent.state).
 *
 * Used for the report's speaking speed and self-introduction length. Nothing
 * is recorded or sent anywhere by this class.
 */
import { ParticipantKind, type Room, Track } from 'livekit-client';

const TICK_MS = 100;
const HANGOVER_MS = 400;
const MIN_THRESHOLD = 0.012;

export interface SpeechStats {
  /** Seconds the person was speaking. */
  userSpeakingSec: number;
  /** Seconds from the start of the self-introduction to the interviewer's next turn. */
  introSec: number;
}

export class SpeechMeter {
  private ctx: AudioContext | undefined;
  private analyser: AnalyserNode | undefined;
  private source: MediaStreamAudioSourceNode | undefined;
  private trackId: string | undefined;
  private buf = new Float32Array(2048);
  private timer: ReturnType<typeof setInterval> | undefined;

  private noiseFloor = 0.01;
  private lastVoiceAt = 0;
  private speakingMs = 0;
  private introStartAt = 0;
  private introSec = 0;
  private introDone = false;

  constructor(private room: Room) {}

  start(): void {
    this.ctx = new AudioContext();
    void this.ctx.resume();
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): SpeechStats {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.source?.disconnect();
    if (this.ctx && this.ctx.state !== 'closed') void this.ctx.close();
    return {
      userSpeakingSec: Math.round(this.speakingMs / 100) / 10,
      introSec: Math.round(this.introSec * 10) / 10,
    };
  }

  private attachMic(): void {
    const track = this.room.localParticipant.getTrackPublication(Track.Source.Microphone)?.track
      ?.mediaStreamTrack;
    if (!track || track.id === this.trackId || !this.ctx) return;
    this.source?.disconnect();
    this.source = this.ctx.createMediaStreamSource(new MediaStream([track]));
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.source.connect(this.analyser);
    this.trackId = track.id;
  }

  private agentSpeaking(): boolean {
    for (const p of this.room.remoteParticipants.values()) {
      if (p.kind === ParticipantKind.AGENT && p.attributes['lk.agent.state'] === 'speaking') {
        return true;
      }
    }
    return false;
  }

  private tick(): void {
    this.attachMic();
    const now = Date.now();
    const agentSpeaking = this.agentSpeaking();

    // The self-introduction ends when the interviewer speaks after it.
    if (this.introStartAt && !this.introDone && agentSpeaking) {
      this.introDone = true;
      this.introSec = Math.max(0, (this.lastVoiceAt || now) - this.introStartAt) / 1000;
    }

    const micPub = this.room.localParticipant.getTrackPublication(Track.Source.Microphone);
    if (!this.analyser || !micPub || micPub.isMuted) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);

    // Follow the background noise slowly; speech is well above it.
    const threshold = Math.max(MIN_THRESHOLD, this.noiseFloor * 3);
    const voiced = rms > threshold;
    if (!voiced) this.noiseFloor = this.noiseFloor * 0.98 + rms * 0.02;

    if (voiced) {
      if (!this.introStartAt && !agentSpeaking) this.introStartAt = now;
      this.lastVoiceAt = now;
    }
    // While the interviewer talks, the person's microphone may pick up the
    // interviewer's voice from the speakers; do not count that.
    if (!agentSpeaking && this.lastVoiceAt && now - this.lastVoiceAt <= HANGOVER_MS) {
      this.speakingMs += TICK_MS;
    }
  }
}
