// Where the camera is at every moment of the way down, and which light belongs
// to it. `at` runs from 0 (above the clouds) to 1 (at rest in front of the galaxy).
import { MathUtils, Vector3 } from 'three';
import { moments } from './colors.js';

const { clamp, lerp, smoothstep } = MathUtils;

const START = 2.75;   // height above the bottom of the cloud layer
const END = -6;
const DOWN = -0.64;   // the camera first looks straight ahead, and then down along its way
const RAISED = 0.15;  // its lens starts raised, which shows more sky and keeps upright things upright
export const SLOPE = 0.55;   // how far the camera glides forward while it sinks
export const WAY_DOWN = new Vector3(0, -1.5, 0.6);   // x, z and width of the opening in the clouds

export function journeyAt(at) {
  const sunk = ease(clamp(at / 0.86, 0, 1));
  const height = lerp(START, END, sunk);
  const tipped = smoothstep(-height, -2.75, 0.1);
  return {
    eye: new Vector3(WAY_DOWN.x, height, WAY_DOWN.y + height * SLOPE),
    pitch: DOWN * tipped,
    raised: RAISED * (1 - tipped),
    colors: colorsAt(at),
  };
}

/** Starts and stops gently, and moves evenly in between. */
function ease(x) {
  const soft = 0.3;
  const speed = 1 / (1 - soft);
  if (x < soft) return (speed * x * x) / (2 * soft);
  if (x > 1 - soft) return 1 - (speed * (1 - x) ** 2) / (2 * soft);
  return speed * (x - soft / 2);
}

function colorsAt(at) {
  let i = 0;
  while (i < moments.length - 2 && at > moments[i + 1].at) i += 1;
  const before = moments[i];
  const after = moments[i + 1];
  const share = smoothstep(at, before.at, after.at);
  const mixed = {};
  for (const [name, value] of Object.entries(before)) {
    mixed[name] = value.isVector3 ? value.clone().lerp(after[name], share) : lerp(value, after[name], share);
  }
  return mixed;
}
