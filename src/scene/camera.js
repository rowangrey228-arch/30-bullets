// Where the camera is at every moment of the way down, and which light belongs
// to it. `at` runs from 0 (above the clouds) to 1 (at rest in front of the galaxy).
import { Euler, MathUtils, Matrix3, Matrix4, Vector2, Vector3 } from 'three';
import { moments } from './colors.js';

const { lerp, smoothstep } = MathUtils;

const REST = 0.76;           // from here on the camera stands still, and only the galaxy comes closer
const RAISED = 0.15;         // its lens starts raised, which shows more sky and keeps upright things upright

// The way through space: once the camera has sunk by d below WAY_TOP, it is at
// WAY[0] + WAY[1] d + WAY[2] d² + WAY[3] d³ (first x, then z). So it glides forward,
// dives through the clouds and levels out below them, in a gentle bend to the left
// and back to the right. cloud-shape.js keeps the clouds away from exactly such a
// curve, so it can't have more than these four parts.
export const WAY = [new Vector2(0, 0.0125), new Vector2(0, -3), new Vector2(-0.19, 0.89), new Vector2(0.043, -0.132)];
export const WAY_TOP = 2.75;

// After every tenth of the way to REST: how high the camera is. The tops of the clouds
// reach from 1 to 2, their undersides lie at -0.15.
const heights = [2.75, 2.50, 2.16, 1.73, 1.24, 0.73, 0.21, -0.28, -0.72, -1.08, -1.40];
// How far it looks up (+) or down (-): down to the clouds first, then up again to the moon.
const looks = [0, -0.04, -0.17, -0.25, -0.23, -0.12, 0.02, 0.09, 0.04, -0.03, -0.03];
// How far it turns to the left (+) or right (-): it keeps an eye on the moon, which hangs on the right.
const turns = [0, -0.01, -0.03, -0.05, -0.06, -0.06, -0.06, -0.07, -0.08, -0.08, -0.08];
// How far it leans to the left (+) or right (-), like a plane in the bends of its way.
const leans = [0, 0.01, 0.04, 0.06, 0.05, 0.02, -0.02, -0.04, -0.04, -0.03, -0.03];

export function cameraAt(at) {
  const share = Math.min(at / REST, 1);
  return {
    eye: wayAt(glide(heights, share)),
    pitch: glide(looks, share),
    yaw: glide(turns, share),
    roll: glide(leans, share),
    raised: RAISED * (1 - smoothstep(at, 0, 0.36)),
    colors: colorsAt(at),
  };
}

function wayAt(height) {
  const sunk = WAY_TOP - height;
  const [x, z] = ['x', 'y'].map((side) => WAY.reduceRight((sum, part) => sum * sunk + part[side], 0));
  return new Vector3(x, height, z);
}

/** Turns a spot on the screen into a direction in the world. */
export function lookAlong({ pitch, yaw, roll, raised }) {
  const [right, up, back] = [new Vector3(), new Vector3(), new Vector3()];
  new Matrix4().makeRotationFromEuler(new Euler(pitch, yaw, roll, 'YXZ')).extractBasis(right, up, back);
  const ahead = up.clone().multiplyScalar(raised).sub(back);
  return new Matrix3().set(right.x, up.x, ahead.x, right.y, up.y, ahead.y, right.z, up.z, ahead.z);
}

/**
 * A soft curve along numbers at even distances, for `x` from 0 to 1. It begins and ends exactly at the
 * first and the last number and passes close to the others, so its speed and its bend never change suddenly.
 */
function glide(numbers, x) {
  const last = numbers.length - 1;
  const i = Math.min(Math.floor(x * last), last - 1);
  const t = x * last - i;
  const before = i > 0 ? numbers[i - 1] : 2 * numbers[0] - numbers[1];
  const after = i < last - 1 ? numbers[i + 2] : 2 * numbers[last] - numbers[last - 1];
  return (before * (1 - t) ** 3 + numbers[i] * (4 - 6 * t ** 2 + 3 * t ** 3)
    + numbers[i + 1] * (1 + 3 * t + 3 * t ** 2 - 3 * t ** 3) + after * t ** 3) / 6;
}

function colorsAt(at) {
  let i = 0;
  while (i < moments.length - 2 && at > moments[i + 1].at) i += 1;
  const { at: from, ...before } = moments[i];
  const { at: to, ...after } = moments[i + 1];
  const share = Math.min((at - from) / (to - from), 1);
  return Object.fromEntries(Object.entries(before).map(([name, value]) => [
    name, value.isVector3 ? value.clone().lerp(after[name], share) : lerp(value, after[name], share),
  ]));
}
