// The sky as two pictures, painted once at the start, so that the scene only has to look them up:
// its colors, and the clouds that are too far away to fly through.
import { paintFarClouds } from './far-clouds.js';
import { paintSkyColors } from './sky-colors.js';

/** What sky.glsl needs, by name. */
export async function makeSky(renderer) {
  return { sky: { value: paintSkyColors() }, farClouds: { value: await paintFarClouds(renderer) } };
}
