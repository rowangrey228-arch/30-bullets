// Where every ray begins: a little earlier or later than its neighbors, so that no steps show.
// The numbers lie evenly but without any order. In a regular pattern, what is left of them after
// blending would look like dots or stripes, this way it looks like the fine grain of a photo.
import { DataTexture, FloatType, NearestFilter, RedFormat, RepeatWrapping } from 'three';
import { repeatable } from './placing.js';

export const SIDE = 64;        // the table repeats after this many rays
const NEAR = 6;                // how far two spots know of each other

/** SIDE x SIDE different numbers between 0 and 1. Numbers that are nearly the same never lie close to each other. */
export function grain() {
  const spots = SIDE * SIDE;
  const random = repeatable(11);
  const crowd = Float64Array.from({ length: spots }, () => random() * 1e-6);
  const numbers = new Float32Array(spots);
  const taken = new Uint8Array(spots);
  for (let next = 0; next < spots; next += 1) {
    // The next number goes to the spot that is farthest from all the numbers just before it.
    let best = -1;
    for (let i = 0; i < spots; i += 1) if (!taken[i] && (best < 0 || crowd[i] < crowd[best])) best = i;
    taken[best] = 1;
    numbers[best] = (next + 0.5) / spots;
    const x = best % SIDE;
    const y = (best - x) / SIDE;
    for (let down = -NEAR; down <= NEAR; down += 1) {
      for (let across = -NEAR; across <= NEAR; across += 1) {
        const i = ((y + down + SIDE) % SIDE) * SIDE + ((x + across + SIDE) % SIDE);
        crowd[i] += Math.exp(-(across * across + down * down) / 7.2);
      }
    }
  }
  return numbers;
}

/** The same as a picture for the graphics card. */
export function grainPicture() {
  const picture = new DataTexture(grain(), SIDE, SIDE, RedFormat, FloatType);
  picture.wrapS = RepeatWrapping;
  picture.wrapT = RepeatWrapping;
  picture.minFilter = NearestFilter;
  picture.magFilter = NearestFilter;
  picture.needsUpdate = true;
  return picture;
}
