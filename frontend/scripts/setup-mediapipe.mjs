// Copy the MediaPipe WASM files and download the face model into public/,
// so the camera analysis loads them from this site (not from a CDN).
// Runs after `pnpm install` (postinstall). The files are not kept in git.
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const out = join(root, 'public', 'mediapipe');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

mkdirSync(join(out, 'wasm'), { recursive: true });
for (const f of readdirSync(src)) copyFileSync(join(src, f), join(out, 'wasm', f));

const model = join(out, 'face_landmarker.task');
if (!existsSync(model)) {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`model download failed: ${res.status}`);
  writeFileSync(model, Buffer.from(await res.arrayBuffer()));
}
console.log('MediaPipe files ready in public/mediapipe');
