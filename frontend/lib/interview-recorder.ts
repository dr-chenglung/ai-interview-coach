/**
 * Records one interview in the browser: the person's camera (or a placeholder
 * when it is off), the person's microphone and the interviewer's voice.
 *
 * The camera is drawn onto a canvas and the canvas is recorded, so turning the
 * camera on or off during the interview does not break the recording. All
 * audio tracks are mixed with Web Audio. The result stays in this browser.
 */
import fixWebmDuration from 'fix-webm-duration';
import { type Room, Track } from 'livekit-client';

const WIDTH = 640;
const HEIGHT = 480;
const FPS = 15;

const MIME_CANDIDATES = [
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
  'video/mp4;codecs=avc1,mp4a',
  'video/mp4',
];

export function canRecord(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    'captureStream' in HTMLCanvasElement.prototype
  );
}

function pickMimeType(): string | undefined {
  return MIME_CANDIDATES.find((t) => MediaRecorder.isTypeSupported(t));
}

export class InterviewRecorder {
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d')!;
  private video = document.createElement('video');
  private cameraTrackId: string | undefined;
  private audioCtx: AudioContext | undefined;
  private dest: MediaStreamAudioDestinationNode | undefined;
  private sources = new Map<string, MediaStreamAudioSourceNode>();
  private recorder: MediaRecorder | undefined;
  private chunks: Blob[] = [];
  private timer: ReturnType<typeof setInterval> | undefined;
  private startedAt = 0;
  private mimeType = '';

  constructor(private room: Room) {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
    // Browsers may not decode a video element that is not in the page, so
    // keep it in the page but invisible.
    Object.assign(this.video.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: '2px',
      height: '2px',
      opacity: '0',
      pointerEvents: 'none',
    });
  }

  start(): void {
    document.body.appendChild(this.video);
    this.audioCtx = new AudioContext();
    void this.audioCtx.resume();
    this.dest = this.audioCtx.createMediaStreamDestination();

    this.syncTracks();
    this.draw();

    const stream = new MediaStream([
      ...this.canvas.captureStream(FPS).getVideoTracks(),
      ...this.dest.stream.getAudioTracks(),
    ]);
    const mimeType = pickMimeType();
    this.recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 800_000,
      audioBitsPerSecond: 64_000,
    });
    this.mimeType = this.recorder.mimeType || mimeType || 'video/webm';
    this.recorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data);
    };
    this.startedAt = Date.now();
    this.recorder.start(1000);
    this.timer = setInterval(() => {
      this.syncTracks();
      this.draw();
    }, 1000 / FPS);
  }

  /** Stop and return the recording, or null if nothing was recorded. */
  async stop(): Promise<{ blob: Blob; type: string } | null> {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    const recorder = this.recorder;
    this.recorder = undefined;
    if (!recorder || recorder.state === 'inactive') {
      await this.cleanup();
      return null;
    }
    await new Promise<void>((resolve) => {
      recorder.onstop = () => resolve();
      recorder.stop();
    });
    recorder.stream.getTracks().forEach((t) => t.stop());
    await this.cleanup();
    if (this.chunks.length === 0) return null;
    const type = this.mimeType.split(';')[0];
    let blob = new Blob(this.chunks, { type });
    // MediaRecorder's WebM files have no duration, so the player cannot seek.
    if (type.includes('webm')) {
      try {
        blob = await fixWebmDuration(blob, Date.now() - this.startedAt, { logger: false });
      } catch {
        // Keep the unfixed file; it still plays from the start.
      }
    }
    return { blob, type };
  }

  private async cleanup(): Promise<void> {
    this.video.srcObject = null;
    this.video.remove();
    this.sources.forEach((s) => s.disconnect());
    this.sources.clear();
    if (this.audioCtx && this.audioCtx.state !== 'closed') await this.audioCtx.close();
  }

  /** Follow the camera and connect every audio track (mine and the interviewer's). */
  private syncTracks(): void {
    const local = this.room.localParticipant;
    const camPub = local.getTrackPublication(Track.Source.Camera);
    const camTrack = camPub && !camPub.isMuted ? camPub.track?.mediaStreamTrack : undefined;
    if (camTrack?.id !== this.cameraTrackId) {
      this.cameraTrackId = camTrack?.id;
      this.video.srcObject = camTrack ? new MediaStream([camTrack]) : null;
      if (camTrack) void this.video.play().catch(() => undefined);
    }

    if (!this.audioCtx || !this.dest) return;
    const audioTracks: MediaStreamTrack[] = [];
    const mic = local.getTrackPublication(Track.Source.Microphone)?.track?.mediaStreamTrack;
    if (mic) audioTracks.push(mic);
    this.room.remoteParticipants.forEach((p) => {
      p.audioTrackPublications.forEach((pub) => {
        const t = pub.track?.mediaStreamTrack;
        if (t) audioTracks.push(t);
      });
    });
    for (const t of audioTracks) {
      if (this.sources.has(t.id) || t.readyState === 'ended') continue;
      const src = this.audioCtx.createMediaStreamSource(new MediaStream([t]));
      src.connect(this.dest);
      this.sources.set(t.id, src);
    }
  }

  private draw(): void {
    const { ctx, video } = this;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    if (this.cameraTrackId && video.readyState >= 2 && video.videoWidth > 0) {
      // Cover the canvas, keeping the camera's aspect ratio. Mirror it, as the
      // person saw themselves during the interview.
      const scale = Math.max(WIDTH / video.videoWidth, HEIGHT / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.save();
      ctx.translate(WIDTH, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(video, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h);
      ctx.restore();
    } else {
      ctx.fillStyle = '#9ca3af';
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('攝影機未開啟（只錄聲音）', WIDTH / 2, HEIGHT / 2);
    }

    const sec = this.startedAt ? Math.floor((Date.now() - this.startedAt) / 1000) : 0;
    const label = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(12, HEIGHT - 44, 92, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '18px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(label, 24, HEIGHT - 21);
  }
}
