// Very thin clouds far above everything else: long threads of ice, in a few wide patches with clear
// sky between them. They are painted once, at the start, as flat as one sees them from a plane.
import { DataTexture, LinearFilter, RedFormat } from 'three';

const WIDTH = 512;
const HEIGHT = 192;
// How far the picture reaches to each side and up, if everything were 1 away. The same as in sky.glsl.
const WIDE = 1.62;
const HIGH = 0.86;
const WIND = -0.42;        // the direction of the threads
const PATCHES = [0.49, 0.78];   // from where to where a place turns from clear sky into cloud

export function paintHighClouds() {
  const data = new Uint8Array(WIDTH * HEIGHT);
  const along = Math.cos(WIND);
  const across = Math.sin(WIND);
  for (let row = 0; row < HEIGHT; row += 1) {
    // Squared, because the lowest few degrees show the most.
    const share = (row + 0.5) / HEIGHT;
    const y = Math.max(share * share * HIGH, 0.004);
    const away = 1 / y;
    // How far apart two dots of the picture are on the clouds. What is finer than that can't be shown.
    const stepSide = (2 * WIDE) / WIDTH / y;
    const stepAway = (2 * share * HIGH) / HEIGHT / (y * y);
    const stepU = Math.hypot(stepSide * along, stepAway * across);
    const stepV = Math.hypot(stepSide * across, stepAway * along);
    // The way through the thin layer is longer near the horizon, but there is also more air in front of it.
    const seen = (Math.min(1 / Math.max(y, 0.05), 9) / 3) * Math.exp(-0.055 / y);
    for (let column = 0; column < WIDTH; column += 1) {
      const side = (((column + 0.5) / WIDTH) * 2 - 1) * WIDE * away;
      const u = side * along + away * across;
      const v = away * along - side * across;
      const patch = smoothstep(...PATCHES, layers(u * 0.13 + 4.2, v * 0.22 + 1.7, 3, 3, stepU * 0.13, stepV * 0.22, 0.5));
      if (patch === 0) continue;
      const bent = v + (layers(u * 0.23, v * 0.23, 43, 3, stepU * 0.23, stepV * 0.23, 0.5) - 0.5) * 2.6;
      const threads = layers(u * 0.16, bent * 1.9, 83, 5, stepU * 0.16, stepV * 1.9, 0.62);
      const fine = layers(u * 0.5, bent * 6.5, 123, 3, stepU * 0.5, stepV * 6.5, 0.6);
      const thick = Math.min(Math.max((threads - 0.38) * 2.4, 0), 1) * (0.65 + 0.7 * fine);
      data[row * WIDTH + column] = Math.min(patch * thick * seen, 1) * 255;
    }
  }
  const picture = new DataTexture(data, WIDTH, HEIGHT, RedFormat);
  picture.minFilter = LinearFilter;
  picture.magFilter = LinearFilter;
  picture.needsUpdate = true;
  return picture;
}

/** Waves on waves, each about half as big as the one before. Those that are too fine to be shown are left out. */
function layers(x, y, seed, count, stepX, stepY, weaker) {
  let sum = 0;
  let whole = 0;
  let size = 1;
  let finer = 1;
  for (let i = 0; i < count; i += 1) {
    const clear = Math.min(1.5 - Math.hypot(stepX * finer, stepY * finer) * 2.2, 1);
    sum += size * (clear > 0 ? 0.5 + (waves(x * finer + i * 17.3, y * finer - i * 9.1, seed + i) - 0.5) * clear : 0.5);
    whole += size;
    size *= weaker;
    finer *= 2.03;
  }
  return sum / whole;
}

/** Smooth hills and valleys between random heights, from 0 to 1. */
function waves(x, y, seed) {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const u = soft(x - column);
  const v = soft(y - row);
  return (height(column, row, seed) * (1 - u) + height(column + 1, row, seed) * u) * (1 - v)
    + (height(column, row + 1, seed) * (1 - u) + height(column + 1, row + 1, seed) * u) * v;
}

function height(column, row, seed) {
  let mixed = (Math.imul(column, 374761393) + Math.imul(row, 668265263) + Math.imul(seed, 1274126177)) | 0;
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) & 0xffff) / 0xffff;
}

const soft = (t) => t * t * t * (t * (t * 6 - 15) + 10);

function smoothstep(from, to, x) {
  const share = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
}
