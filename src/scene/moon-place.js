// Where the moon hangs: at the middle right of the first screen, just above the clouds.
// It lights everything above the clouds, so every part of the scene takes its light from here.
import { Vector3 } from 'three';
import settings from '../../settings.js';
import { cameraAt, lookAlong } from './camera.js';

// Its middle on the first screen, from -1 to 1 (to the right and up), and its radius in halves of the height.
const WIDE = { right: 0.71, up: 0.12, radius: 0.28 };
const TALL = { right: 0.50, up: 0.00, radius: 0.15 };

// Its light comes from a little higher than its picture. Nobody can see that, and the clouds get more shape.
const LIFTED = 0.16;

/** `lens` is how much the camera sees to each side and up. */
export function placeMoon(lens) {
  const { right, up, radius } = lens.x > lens.y ? WIDE : TALL;
  const direction = new Vector3(right * lens.x, up * lens.y, 1).applyMatrix3(lookAlong(cameraAt(0)));
  return {
    direction,                                                                   // from the camera to its middle
    light: direction.clone().add(new Vector3(0, LIFTED, 0)).normalize(),         // where its light comes from
    radius: radius * lens.y * settings.night.moonSize,                           // on the screen, counted like `lens`
  };
}
