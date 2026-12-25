// ============================================
// Maate Web — What the camera sees
// Light, sharpness and movement: the same steps as in GuardVision Lab, written for the browser.
// Then the hand going to the mouth. No picture is kept or sent.
// ============================================

export interface Look {
  /** 0 to 255 */
  light: number;
  /** Variance of the Laplacian. Low means blurred, or nothing there. */
  sharp: number;
  /** Share of the picture that changed since the last look, 0 to 100 */
  motion: number;
  grey: Uint8Array;
}

const CHANGED = 25;

export function look(rgba: Uint8ClampedArray, width: number, before?: Uint8Array | null): Look {
  const n = rgba.length / 4;
  const grey = new Uint8Array(n);
  let light = 0;
  let changed = 0;
  for (let i = 0; i < n; i++) {
    const g = 0.299 * rgba[i * 4]! + 0.587 * rgba[i * 4 + 1]! + 0.114 * rgba[i * 4 + 2]!;
    grey[i] = g;
    light += g;
    if (before && Math.abs(g - before[i]!) > CHANGED) changed++;
  }
  let sum = 0;
  let squares = 0;
  let count = 0;
  for (let y = 1; y < n / width - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const l = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - width]! - grey[i + width]!;
      sum += l;
      squares += l * l;
      count++;
    }
  const mean = count ? sum / count : 0;
  return {
    light: light / n,
    sharp: count ? squares / count - mean * mean : 0,
    motion: (changed / n) * 100,
    grey,
  };
}

/** What to change before it is worth reading, or an empty string */
export function hint(l: Look): string {
  if (l.light < 45) return 'It is too dark. Move to a light.';
  if (l.motion > 18) return 'Hold it still.';
  if (l.sharp < 25) return 'Hold the back of the strip in front of the camera.';
  return '';
}

export interface Point {
  x: number;
  y: number;
}
export interface Sight {
  /** Width of the face, and where the mouth is. Same units as the fingers. */
  face: { width: number; mouth: Point } | null;
  fingers: Point[];
}
export interface Watch {
  face: Sight['face'];
  faceAt: number;
  nearSince: number | null;
  /** The hand stayed at the mouth and then left it */
  times: number;
  state: 'noFace' | 'waiting' | 'atMouth';
}

export const START: Watch = { face: null, faceAt: 0, nearSince: null, times: 0, state: 'noFace' };
const NEAR = 0.38;
const HOLD_MS = 300;
/** A hand in front of the mouth can hide the face, so the last place is kept this long */
const REMEMBER_MS = 1500;

export function watch(prev: Watch, seen: Sight, at: number): Watch {
  const face = seen.face ?? (at - prev.faceAt < REMEMBER_MS ? prev.face : null);
  const faceAt = seen.face ? at : prev.faceAt;
  if (!face) return { ...prev, face: null, nearSince: null, state: 'noFace' };
  const near = seen.fingers.some(
    (f) => Math.hypot(f.x - face.mouth.x, f.y - face.mouth.y) < NEAR * face.width,
  );
  if (near) return { ...prev, face, faceAt, nearSince: prev.nearSince ?? at, state: 'atMouth' };
  const stayed = prev.nearSince !== null && at - prev.nearSince >= HOLD_MS;
  return { face, faceAt, nearSince: null, times: prev.times + (stayed ? 1 : 0), state: 'waiting' };
}
