// The sky as two small pictures, so that the scene only has to look them up: its colors, and the thin clouds in it.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, MathUtils, RGBAFormat } from 'three';
import { lightFor, skyAwayFromSun, skyNearSun } from './colors.js';
import { curveThrough } from './curve.js';
import { paintHighClouds } from './high-clouds.js';

const WIDTH = 256;

/** What sky.glsl needs, by name. */
export function makeSky() {
  return { sky: { value: paintColors() }, highClouds: { value: paintHighClouds() } };
}

/** From the horizon (left) to straight above (right), and from the side away from the sun to the sun's side. */
function paintColors() {
  const data = new Uint16Array(WIDTH * 2 * 4);
  [skyAwayFromSun, skyNearSun].forEach((stops, row) => {
    // The colors change evenly for the eye when the logarithm of the light does.
    const colorAt = curveThrough(stops.map(([degrees, color]) => [
      Math.sin(MathUtils.degToRad(degrees)), lightFor(color).toArray().map(Math.log),
    ]));
    for (let x = 0; x < WIDTH; x += 1) {
      // Squared, because most of the colors are close to the horizon.
      const color = colorAt((x / (WIDTH - 1)) ** 2).map(Math.exp);
      data.set([...color, 1].map((value) => DataUtils.toHalfFloat(value)), (row * WIDTH + x) * 4);
    }
  });
  const picture = new DataTexture(data, WIDTH, 2, RGBAFormat, HalfFloatType);
  picture.minFilter = LinearFilter;
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return picture;
}
