/**
 * Camera analysis for the report's "鏡頭表現" (plan section 5.3 D).
 *
 * Once a second, while the camera is on, one frame of the person's own camera
 * is analysed IN THE BROWSER with MediaPipe Face Landmarker. Frames are never
 * stored or uploaded; only the totals below are kept with the record.
 *
 * Measured (only things the person can change, nothing about appearance):
 * - face in the picture, and facing the camera (head turned less than about
 *   20 degrees left/right or up/down)
 * - face well framed: near the middle and a reasonable size
 * - how much the head moves between frames
 * - picture brightness
 */
import { type Room, Track } from 'livekit-client';
import type { FaceLandmarker } from '@mediapipe/tasks-vision';

const SAMPLE_MS = 1000;
const FACING_LIMIT_DEG = 20;
const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/mediapipe/face_landmarker.task';

export interface CameraStats {
  /** Seconds the camera was on (sampled). */
  cameraSec: number;
  /** Frames analysed. */
  samples: number;
  /** Share of frames (0-1) with a face. */
  faceRatio: number;
  /** Share of frames (0-1) with a face turned towards the camera. */
  facingRatio: number;
  /** Share of frames with a face (0-1) where the face is well framed. */
  framedRatio: number;
  /** Average movement of the face centre per second (share of picture width). */
  movement: number;
  /** Average picture brightness, 0-255. */
  brightness: number;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

function loadLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const { FaceLandmarker, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      const options = {
        runningMode: 'VIDEO' as const,
        numFaces: 1,
        outputFacialTransformationMatrixes: true,
      };
      try {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...options,
          baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
        });
      } catch {
        return await FaceLandmarker.createFromOptions(fileset, {
          ...options,
          baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
        });
      }
    })();
    landmarkerPromise.catch(() => {
      landmarkerPromise = null;
    });
  }
  return landmarkerPromise;
}

/** Head turn (degrees) from MediaPipe's 4x4 column-major face transform. */
export function headAngles(m: number[]): { yaw: number; pitch: number } {
  const deg = 180 / Math.PI;
  const yaw = Math.atan2(m[8], m[10]) * deg;
  const pitch = Math.asin(Math.max(-1, Math.min(1, -m[9]))) * deg;
  return { yaw, pitch };
}

export class CameraAnalyzer {
  private video = document.createElement('video');
  private canvas = document.createElement('canvas');
  private ctx = this.canvas.getContext('2d', { willReadFrequently: true })!;
  private trackId: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private landmarker: FaceLandmarker | null = null;
  private busy = false;

  private samples = 0;
  private faces = 0;
  private facing = 0;
  private framed = 0;
  private brightnessSum = 0;
  private moveSum = 0;
  private moveCount = 0;
  private lastCenter: { x: number; y: number } | null = null;

  constructor(private room: Room) {
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.autoplay = true;
    Object.assign(this.video.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      width: '2px',
      height: '2px',
      opacity: '0',
      pointerEvents: 'none',
    });
    this.canvas.width = 64;
    this.canvas.height = 48;
  }

  start(): void {
    document.body.appendChild(this.video);
    this.timer = setInterval(() => void this.tick(), SAMPLE_MS);
  }

  /** Stop and return the totals, or undefined if the camera was never analysed. */
  stop(): CameraStats | undefined {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.video.srcObject = null;
    this.video.remove();
    if (this.samples === 0) return undefined;
    const r = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) / 100 : 0);
    return {
      cameraSec: Math.round((this.samples * SAMPLE_MS) / 1000),
      samples: this.samples,
      faceRatio: r(this.faces, this.samples),
      facingRatio: r(this.facing, this.samples),
      framedRatio: r(this.framed, this.faces),
      movement: this.moveCount ? Math.round((this.moveSum / this.moveCount) * 1000) / 1000 : 0,
      brightness: Math.round(this.brightnessSum / this.samples),
    };
  }

  private async tick(): Promise<void> {
    if (this.busy) return;
    const pub = this.room.localParticipant.getTrackPublication(Track.Source.Camera);
    const track = pub && !pub.isMuted ? pub.track?.mediaStreamTrack : undefined;
    if (!track) {
      this.lastCenter = null;
      return;
    }
    if (track.id !== this.trackId) {
      this.trackId = track.id;
      this.video.srcObject = new MediaStream([track]);
      void this.video.play().catch(() => undefined);
      return;
    }
    if (this.video.readyState < 2 || this.video.videoWidth === 0) return;

    this.busy = true;
    try {
      if (!this.landmarker) this.landmarker = await loadLandmarker();
      this.analyse(this.landmarker);
    } catch (error) {
      console.warn('camera analysis unavailable', error);
      if (this.timer) clearInterval(this.timer);
      this.timer = undefined;
    } finally {
      this.busy = false;
    }
  }

  private analyse(landmarker: FaceLandmarker): void {
    // Brightness from a small copy of the frame.
    this.ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height);
    const px = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height).data;
    let luma = 0;
    for (let i = 0; i < px.length; i += 4) {
      luma += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    }
    this.brightnessSum += luma / (px.length / 4);
    this.samples += 1;

    const result = landmarker.detectForVideo(this.video, performance.now());
    const points = result.faceLandmarks[0];
    if (!points || points.length === 0) {
      this.lastCenter = null;
      return;
    }
    this.faces += 1;

    const matrix = result.facialTransformationMatrixes?.[0]?.data;
    if (matrix) {
      const { yaw, pitch } = headAngles(Array.from(matrix));
      if (Math.abs(yaw) < FACING_LIMIT_DEG && Math.abs(pitch) < FACING_LIMIT_DEG) this.facing += 1;
    }

    let minX = 1;
    let maxX = 0;
    let minY = 1;
    let maxY = 0;
    for (const p of points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y);
    }
    const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
    const width = maxX - minX;
    const wellFramed =
      center.x > 0.25 &&
      center.x < 0.75 &&
      center.y > 0.12 &&
      center.y < 0.7 &&
      width > 0.12 &&
      width < 0.65;
    if (wellFramed) this.framed += 1;

    if (this.lastCenter) {
      this.moveSum += Math.hypot(center.x - this.lastCenter.x, center.y - this.lastCenter.y);
      this.moveCount += 1;
    }
    this.lastCenter = center;
  }
}
