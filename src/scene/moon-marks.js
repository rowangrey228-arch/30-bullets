// Turns the map of the moon (moon-map.js) into what the graphics card needs to paint it: a small chart of the
// dark plains, and a long list of marks. Every crater and every patch of a bright ray is one mark.
import { craters, islands, plains, rays, streaks, tints } from './moon-map.js';
import { repeatable } from './placing.js';

export const MOON_KM = 1737.4;      // its radius
export const CRATER_REACH = 2.4;    // a crater changes the ground up to this many times its radius
export const DAB_REACH = 1.7;

const SMALLEST = 8;                 // kilometres. Smaller craters would be smaller than a pixel
const SMALL_CRATERS = 15000;        // on the side we see, if it had no plains
const rad = (degrees) => (degrees * Math.PI) / 180;

/** A place on a ball of radius 1, seen from the front: x to the right, y up, z towards us. */
export function onBall(east, north) {
  const [e, n] = [rad(east), rad(north)];
  return [Math.cos(n) * Math.sin(e), Math.sin(n), Math.cos(n) * Math.cos(e)];
}

/**
 * The chart: for every spot of the disc whether it belongs to a plain (red), how dark that plain is (green) and how
 * bluish (blue). Green and blue are multiplied by red, so that the smaller, blurred copies of the chart can be
 * divided by it again.
 */
export function drawChart(size, fill) {
  const plain = new Float32Array(size * size);
  const dark = new Float32Array(size * size);
  const blue = new Float32Array(size * size);
  const paint = ({ shore, dark: d = 0, blue: b = 0 }, value) => {
    eachPixelInside(rounded(shore), size, fill, (i, share) => {
      plain[i] += (value - plain[i]) * share;
      dark[i] += (value * d - dark[i]) * share;
      blue[i] += (value * (b * 0.5 + 0.5) - blue[i]) * share;
    });
  };
  plains.forEach((one) => paint(one, 1));
  islands.forEach((one) => paint(one, 0));

  const chart = new Uint8Array(size * size * 4).fill(255);
  for (let i = 0; i < size * size; i += 1) {
    chart[i * 4] = plain[i] * 255;
    chart[i * 4 + 1] = dark[i] * 255;
    chart[i * 4 + 2] = blue[i] * 255;
  }
  return chart;
}

/** Cuts the corners of a shore twice, so that it has none. */
function rounded(shore) {
  let points = [];
  for (let i = 0; i < shore.length; i += 2) points.push(onBall(shore[i], shore[i + 1]));
  for (let round = 0; round < 2; round += 1) {
    points = points.flatMap((a, i) => {
      const b = points[(i + 1) % points.length];
      return [0.25, 0.75].map((share) => a.map((part, k) => part + (b[k] - part) * share));
    });
  }
  return points;
}

/** Calls `paint` for every pixel inside the shore, with the share of the pixel that lies inside. */
function eachPixelInside(points, size, fill, paint) {
  const at = points.map(([x, y]) => [((x * fill + 1) / 2) * size, ((y * fill + 1) / 2) * size]);
  const heights = at.map(([, y]) => y);
  const LINES = 4;
  const inside = new Float32Array(size);
  for (let row = Math.max(Math.floor(Math.min(...heights)), 0); row <= Math.min(Math.max(...heights), size - 1); row += 1) {
    inside.fill(0);
    for (let line = 0; line < LINES; line += 1) {
      const y = row + (line + 0.5) / LINES;
      const crossings = [];
      at.forEach(([x1, y1], i) => {
        const [x2, y2] = at[(i + 1) % at.length];
        if ((y1 <= y) !== (y2 <= y)) crossings.push(x1 + ((y - y1) / (y2 - y1)) * (x2 - x1));
      });
      crossings.sort((a, b) => a - b);
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const [from, to] = [Math.max(crossings[i], 0), Math.min(crossings[i + 1], size)];
        for (let x = Math.floor(from); x < to; x += 1) inside[x] += (Math.min(to, x + 1) - Math.max(from, x)) / LINES;
      }
    }
    for (let x = 0; x < size; x += 1) if (inside[x] > 0) paint(row * size + x, Math.min(inside[x], 1));
  }
}

/**
 * All craters, eight numbers each: place on the ball (3), radius, how deep (1 = fresh), how bright the fresh rock
 * around it, how dark its floor, and a number that decides about the shape of its rim.
 */
export function craterMarks(chart, size, fill) {
  const random = repeatable(7);
  const marks = [];
  const named = craters.map(([, north, east, km, { bright = 0, floor = 0 } = {}]) => {
    const place = onBall(east, north);
    const fresh = bright > 0.5 ? 1 : floor > 0.25 ? 0.4 : 0.62;
    marks.push(...place, km / 2 / MOON_KM, fresh, bright, floor, random());
    return [...place, km / 2 / MOON_KM];
  });
  const isPlain = (x, y) => chart[(Math.floor(((y * fill + 1) / 2) * size) * size + Math.floor(((x * fill + 1) / 2) * size)) * 4] > 90;
  for (let i = 0; i < SMALL_CRATERS; i += 1) {
    const z = random();
    const turn = random() * 2 * Math.PI;
    const [x, y] = [Math.cos(turn), Math.sin(turn)].map((part) => part * Math.sqrt(1 - z * z));
    // The real law: four times as many craters of half the size.
    const km = Math.min(SMALLEST / Math.sqrt(1 - random() * 0.996), 110);
    const age = random();
    const chance = random();
    const seed = random();
    const radius = km / 2 / MOON_KM;
    if (isPlain(x, y) && (chance > 0.07 || km > 26)) continue;
    // Not on top of a well known one, unless it is much smaller.
    if (named.some(([nx, ny, nz, nr]) => radius > nr * 0.3 && (x - nx) ** 2 + (y - ny) ** 2 + (z - nz) ** 2 < (nr + radius * 0.8) ** 2)) continue;
    const fresh = age > 0.965;
    marks.push(x, y, z, radius, fresh ? 1 : 0.15 + 0.65 * age * age, fresh ? 0.5 + 0.7 * seed : 0, 0, seed);
  }
  return new Float32Array(marks);
}

/**
 * All patches of bright dust, eight numbers each: place on the ball (3), half its length, the direction it points
 * to (cosine and sine, from east to north), half its width, and how bright.
 */
export function dustMarks() {
  const random = repeatable(11);
  const marks = [];
  const patch = (from, direction, away, aside, length, width, bright) => {
    const [place, heading] = walk(from, direction, away);
    const [there] = aside ? walk(place, heading + Math.PI / 2, aside) : [place];
    marks.push(...there, length, Math.cos(heading), Math.sin(heading), width, bright);
  };
  for (const { at: [east, north], ground, reach, strong, count, long } of rays) {
    const middle = onBall(east, north);
    // Bright ground all around, ragged at its edge.
    for (let i = 0; i < 90; i += 1) {
      const away = rad(ground) * (0.15 + 0.85 * Math.sqrt(random()));
      patch(middle, random() * 2 * Math.PI, away, 0, rad(ground) * (0.1 + 0.22 * random()), rad(ground) * (0.02 + 0.06 * random()),
        strong * 0.34 * (1.15 - away / rad(ground)) * (0.5 + random()));
    }
    // Many thin rays of every length.
    for (let i = 0; i < count; i += 1) {
      const direction = random() * 2 * Math.PI;
      const end = ground + (reach - ground) * random() ** 1.6;
      ray(middle, direction, ground * 0.3, end, strong * (0.10 + 0.22 * random()), 0.10 + 0.22 * random());
    }
    for (const [direction, from, to, strength] of long) {
      for (let i = 0; i < 3; i += 1) {
        ray(middle, rad(90 - direction + (random() - 0.5) * 2.4), from, to, strong * strength * 0.30, 0.22 + 0.3 * random());
      }
    }
  }
  for (const [east1, north1, east2, north2, width, bright] of streaks) {
    const [a, b] = [onBall(east1, north1), onBall(east2, north2)];
    const [direction, away] = towards(a, b);
    for (let i = 0; i < 2; i += 1) ray(a, direction, 0, away * 180 / Math.PI, bright * 0.42, width);
  }
  // A ray is a row of patches that grow weaker, wider and rarer.
  function ray(middle, direction, from, to, bright, width) {
    const bend = (random() - 0.5) * 0.1;
    for (let away = from; away < to; away += width * (1.2 + 2.4 * random())) {
      const gone = (away - from) / (to - from);
      const size = width * (0.5 + 1.1 * random()) * (0.7 + 0.8 * gone);
      patch(middle, direction + bend * gone, rad(away), rad((random() - 0.5) * width * 1.2), rad(size * (1.4 + 2.4 * random())), rad(size * 0.55),
        bright * (0.4 + 1.2 * random()) * (1 - gone) ** 0.7);
    }
  }
  // Wide areas of the land that are a little brighter or darker.
  for (const [east, north, width, light] of tints) marks.push(...onBall(east, north), rad(width), 1, 0, rad(width), light);
  // And small fresh spots everywhere, most of them tiny.
  for (let i = 0; i < 1500; i += 1) {
    const z = random();
    const turn = random() * 2 * Math.PI;
    const size = rad(0.16 + 0.5 * random() ** 4);
    marks.push(Math.cos(turn) * Math.sqrt(1 - z * z), Math.sin(turn) * Math.sqrt(1 - z * z), z, size, 1, 0, size, 0.25 + 1.1 * random() ** 3);
  }
  return new Float32Array(marks);
}

/** From a place on the ball into a direction (an angle from east to north): the new place, and the direction there. */
function walk(place, direction, away) {
  const [east, north] = compass(place);
  const heading = [0, 1, 2].map((k) => east[k] * Math.cos(direction) + north[k] * Math.sin(direction));
  const there = [0, 1, 2].map((k) => place[k] * Math.cos(away) + heading[k] * Math.sin(away));
  const onward = [0, 1, 2].map((k) => heading[k] * Math.cos(away) - place[k] * Math.sin(away));
  const [eastThere, northThere] = compass(there);
  return [there, Math.atan2(dot(onward, northThere), dot(onward, eastThere))];
}

/** The direction from one place to another, and how far it is. */
function towards(a, b) {
  const [east, north] = compass(a);
  return [Math.atan2(dot(b, north), dot(b, east)), Math.acos(Math.min(dot(a, b), 1))];
}

/** Which way is east and which way is north, at a place on the ball. */
function compass([x, y, z]) {
  const long = Math.hypot(x, z) || 1;
  const east = [z / long, 0, -x / long];
  return [east, [y * east[2], z * east[0] - x * east[2], -y * east[0]]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
