// The sunset as a strip of colors, so that the picture only has to look them up.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';
import { lightFor, skyAwayFromSun, skyNearSun } from './colors.js';

const WIDTH = 256;

export function makeSky() {
  const data = new Uint16Array(WIDTH * 2 * 4);
  [skyAwayFromSun, skyNearSun].forEach((stops, row) => {
    const colorAt = curveThrough(stops.map(({ up, color }) => [up, lightFor(color).toArray()]));
    for (let x = 0; x < WIDTH; x += 1) {
      // Squared, because most of the colors are close to the horizon.
      const color = colorAt((x / (WIDTH - 1)) ** 2);
      color.forEach((value, part) => {
        data[(row * WIDTH + x) * 4 + part] = DataUtils.toHalfFloat(value);
      });
    }
  });
  const strip = new DataTexture(data, WIDTH, 2, RGBAFormat, HalfFloatType);
  strip.minFilter = LinearFilter;
  strip.magFilter = LinearFilter;
  strip.needsUpdate = true;
  return strip;
}

/** A smooth curve through colors, without the flat spots that would show up as stripes. */
function curveThrough(points) {
  const log = points.map(([at, color]) => [at, color.map(Math.log)]);
  const slopes = log.map(([at, color], i) => {
    const [atBefore, before] = log[Math.max(i - 1, 0)];
    const [atAfter, after] = log[Math.min(i + 1, log.length - 1)];
    return color.map((_, part) => (after[part] - before[part]) / (atAfter - atBefore));
  });
  return (at) => {
    let i = 0;
    while (i < log.length - 2 && at > log[i + 1][0]) i += 1;
    const [start, from] = log[i];
    const [end, to] = log[i + 1];
    const width = end - start;
    const t = Math.min((at - start) / width, 1);
    return from.map((value, part) => Math.exp(
      value * (1 + 2 * t) * (1 - t) ** 2
      + slopes[i][part] * width * t * (1 - t) ** 2
      + to[part] * t ** 2 * (3 - 2 * t)
      + slopes[i + 1][part] * width * t ** 2 * (t - 1),
    ));
  };
}
