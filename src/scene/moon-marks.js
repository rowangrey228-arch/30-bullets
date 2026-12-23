// Turns the map of the moon (moon-map.js) into what the graphics card needs to paint it: a small chart of the
// dark plains, and a long list of marks. Every crater and every patch of a bright ray is one mark.
import { craters, islands, plains, rays, streaks, tints } from './moon-map.js';
import { repeatable } from './placing.js';

export const CHART = 512;            // the chart has this many pixels each way
export const FILL = 0.97;            // how much of its picture the moon covers, the same number as in moon.glsl
export const MOON_KM = 1737.4;       // its radius
export const CRATER_REACH = 2.4;    // a crater changes the ground up to this many times its radius
export const DAB_REACH = 1.7;

const SMALLEST = 8;                 // kilometres. Smaller craters would be smaller than a pixel
const SMALL_CRATERS = 20000;        // on the side we see, if it had no plains
export const DARKEST = 1.3;           // the chart keeps darknesses up to this one
const rad = (degrees) => (degrees * Math.PI) / 180;

/** A place on a ball of radius 1, seen from the front: x to the right, y up, z towards us. */
export function onBall(east, north) {
  const [e, n] = [rad(east), rad(north)];
  return [Math.cos(n) * Math.sin(e), Math.sin(n), Math.cos(n) * Math.cos(e)];
}

/**
 * The chart: for every spot of the disc whether it belongs to a plain (red), how dark that plain is (green), how
 * bluish (blue), and how torn its shore is (alpha). The last three are multiplied by red, so that the smaller,
 * blurred copies of the chart can be divided by it again.
 */
export function drawChart() {
  const [plain, dark, blue, torn] = [0, 1, 2, 3].map(() => new Float32Array(CHART * CHART));
  const paint = ({ shore, dark: d = 0, blue: b = 0, torn: t = 0.4 }, value) => {
    eachPixelInside(rounded(shore), (i, share) => {
      plain[i] += (value - plain[i]) * share;
      dark[i] += (value * d - dark[i]) * share;
      blue[i] += (value * (b * 0.5 + 0.5) - blue[i]) * share;
      torn[i] += (value * t - torn[i]) * share;
    });
  };
  plains.forEach((one) => paint(one, 1));
  islands.forEach((one) => paint(one, 0));

  const chart = new Uint8Array(CHART * CHART * 4);
  for (let i = 0; i < CHART * CHART; i += 1) {
    chart[i * 4] = plain[i] * 255;
    chart[i * 4 + 1] = (dark[i] / DARKEST) * 255;
    chart[i * 4 + 2] = blue[i] * 255;
    chart[i * 4 + 3] = torn[i] * 255;
  }
  return chart;
}

/** Any place on the side of the moon that we see, all equally likely. */
function someplace(random) {
  const z = random();
  const turn = random() * 2 * Math.PI;
  const out = Math.sqrt(1 - z * z);
  return [Math.cos(turn) * out, Math.sin(turn) * out, z];
}

/** How much of a pixel of the chart is dark plain (0 to 1), at a place on the ball that we see from the front. */
function lavaAt(chart, x, y) {
  const [column, row] = [x, y].map((part) => Math.floor(((part * FILL + 1) / 2) * CHART));
  return chart[(row * CHART + column) * 4] / 255;
}

const isPlain = (chart, x, y) => lavaAt(chart, x, y) > 0.35;

/** The same for the area around it. Between 0 and 1 it is a shore. */
function lavaAround(chart, x, y) {
  let sum = 0;
  for (let i = 0; i < 8; i += 1) sum += lavaAt(chart, x + 0.03 * Math.cos(i * 0.785), y + 0.03 * Math.sin(i * 0.785)) / 8;
  return sum;
}

/** A smooth curve through all points of a shore, with four short lines from each point to the next. */
function rounded(shore) {
  const points = [];
  for (let i = 0; i < shore.length; i += 2) points.push(onBall(shore[i], shore[i + 1]));
  const near = (i) => points[(i + points.length) % points.length];
  return points.flatMap((here, i) => [0, 0.25, 0.5, 0.75].map((t) => here.map((part, k) => {
    const [before, next, after] = [near(i - 1)[k], near(i + 1)[k], near(i + 2)[k]];
    return part + 0.5 * t * (next - before + t * (2 * before - 5 * part + 4 * next - after + t * (3 * (part - next) + after - before)));
  })));
}

/** Calls `paint` for every pixel inside the shore, with the share of the pixel that lies inside. */
function eachPixelInside(points, paint) {
  const LINES = 4;            // so many thin lines through every row of pixels
  const toLine = (y) => ((y * FILL + 1) / 2) * CHART * LINES - 0.5;
  const crossings = new Map();
  points.forEach(([x1, y1], i) => {
    const [x2, y2] = points[(i + 1) % points.length];
    const [from, to] = [toLine(y1), toLine(y2)];
    for (let line = Math.max(Math.ceil(Math.min(from, to)), 0); line < Math.max(from, to); line += 1) {
      const x = x1 + ((line - from) / (to - from)) * (x2 - x1);
      if (!crossings.has(line)) crossings.set(line, []);
      crossings.get(line).push(((x * FILL + 1) / 2) * CHART);
    }
  });
  const rows = new Map();
  for (const [line, at] of crossings) {
    const row = Math.floor(line / LINES);
    if (!rows.has(row)) rows.set(row, new Float32Array(CHART));
    const inside = rows.get(row);
    at.sort((a, b) => a - b);
    for (let i = 0; i + 1 < at.length; i += 2) {
      for (let x = Math.floor(at[i]); x < at[i + 1]; x += 1) inside[x] += (Math.min(at[i + 1], x + 1) - Math.max(at[i], x)) / LINES;
    }
  }
  for (const [row, inside] of rows) inside.forEach((share, x) => { if (share > 0) paint(row * CHART + x, Math.min(share, 1)); });
}

/**
 * All craters, eight numbers each: place on the ball (3), radius, how deep (1 = fresh), how bright the fresh rock
 * around it, how dark its floor, and a number that decides about the shape of its rim.
 */
export function craterMarks(chart) {
  const random = repeatable(7);
  const marks = [];
  const named = craters.map(([, north, east, km, { bright = 0, floor = 0 } = {}]) => {
    const place = onBall(east, north);
    const deep = (floor > 0.2 ? 0.5 : bright > 0.5 ? 0.9 : 0.72) * Math.min(0.45 + km / 90, 1);
    marks.push(...place, km / 2 / MOON_KM, deep, bright, floor, random());
    return [...place, km / 2 / MOON_KM];
  });
  for (let i = 0; i < SMALL_CRATERS; i += 1) {
    const [x, y, z] = someplace(random);
    // The real law: four times as many craters of half the size.
    const km = Math.min(SMALLEST / Math.sqrt(1 - random() * 0.996), 110);
    const age = random();
    const chance = random();
    const seed = random();
    const radius = km / 2 / MOON_KM;
    if (isPlain(chart, x, y) && (chance > 0.07 || km > 26)) continue;
    // Not on top of a well known one, unless it is much smaller.
    if (named.some((one) => radius > one[3] * 0.3 && (x - one[0]) ** 2 + (y - one[1]) ** 2 + (z - one[2]) ** 2 < (one[3] + radius * 0.8) ** 2)) continue;
    const fresh = age > 0.992;
    marks.push(x, y, z, radius, fresh ? 0.6 : 0.1 + Math.min(0.3 + km / 80, 0.7) * age ** 2, fresh ? 0.4 + 0.6 * seed : 0, 0, seed);
  }
  return new Float32Array(marks);
}

/**
 * All patches of bright dust, eight numbers each: place on the ball (3), half its length, the direction it points
 * to (cosine and sine, from east to north), half its width, and how bright.
 */
export function dustMarks(chart) {
  const random = repeatable(11);
  const anywhere = () => someplace(random);
  const marks = [];
  const patch = (from, direction, away, aside, length, width, bright, onPlains = 1) => {
    const [x, y, z, east, north] = walk(from, Math.cos(direction), Math.sin(direction), away);
    const there = aside ? walk([x, y, z], -north, east, aside) : [x, y, z];
    const share = onPlains < 1 && isPlain(chart, there[0], there[1]) ? onPlains : 1;
    if (share === 0) return;
    marks.push(there[0], there[1], there[2], length, east, north, width, bright * share);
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
      ray(middle, direction, ground * 0.3, end, strong * (0.05 + 0.11 * random()), 0.18 + 0.34 * random());
    }
    for (const [direction, from, to, strength] of long) {
      for (let i = 0; i < 3; i += 1) {
        ray(middle, rad(90 - direction + (random() - 0.5) * 3.2), from, to, strong * strength * 0.2, 0.3 + 0.45 * random());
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
  // Tycho's dust lies over the whole south, in thin short stripes that all point away from it.
  const [tychoEast, tychoNorth] = rays[0].at;
  for (let i = 0; i < 3600; i += 1) {
    const away = 9 + 66 * random() ** 1.3;
    const length = 0.35 + 1.1 * random() ** 2;
    patch(onBall(tychoEast, tychoNorth), random() * 2 * Math.PI, rad(away), 0, rad(length), rad(0.12 + 0.16 * random()), (0.15 + 0.75 * random() ** 2) * Math.exp(-away / 45), 0.2);
  }
  // The same dust also lies there in wide, soft bands with greyer ground between them.
  for (let i = 0; i < 420; i += 1) {
    const away = 12 + 62 * random();
    const width = 0.8 + 1.6 * random();
    patch(onBall(tychoEast, tychoNorth), random() * 2 * Math.PI, rad(away), 0, rad(width * (2 + 3 * random())), rad(width), (random() - 0.45) * 0.8, 0.12);
  }
  // The blasts that dug the large basins drew long bright and dark stripes over the land, away from Imbrium.
  for (let i = 0; i < 1500; i += 1) {
    const away = 26 + 90 * random();
    const width = 0.35 + 0.8 * random() ** 2;
    patch(onBall(-16, 33), random() * 2 * Math.PI, rad(away), 0, rad(width * (1.2 + 1.8 * random())), rad(width), (random() - 0.42) * 0.9, 0);
  }
  // Bright hills along the shores, where the lava did not drown everything.
  for (let i = 0; i < 8000; i += 1) {
    const [x, y, z] = anywhere();
    const share = lavaAround(chart, x, y);
    if (share < 0.12 || share > 0.7) continue;
    const size = rad(0.16 + 0.26 * random() ** 2);
    marks.push(x, y, z, size, 1, 0, size, 0.08 + 0.5 * random() ** 2);
  }
  // And small fresh spots everywhere, most of them tiny.
  for (let i = 0; i < 4200; i += 1) {
    const [x, y, z] = anywhere();
    const size = rad(0.2 + 0.55 * random() ** 3);
    marks.push(x, y, z, size, 1, 0, size, (0.1 + 0.7 * random() ** 2) * (isPlain(chart, x, y) ? 0.5 : 1));
  }
  return new Float32Array(marks);
}

/** From a place on the ball into a direction (how much to the east, how much to the north): the new place, and the direction there. */
function walk([x, y, z], toEast, toNorth, away) {
  const [ex, ez, nx, ny, nz] = compass(x, y, z);
  const [hx, hy, hz] = [ex * toEast + nx * toNorth, ny * toNorth, ez * toEast + nz * toNorth];
  const [near, far] = [Math.cos(away), Math.sin(away)];
  const there = [x * near + hx * far, y * near + hy * far, z * near + hz * far];
  const [ox, oy, oz] = [hx * near - x * far, hy * near - y * far, hz * near - z * far];
  const [ex2, ez2, nx2, ny2, nz2] = compass(...there);
  return [...there, ox * ex2 + oz * ez2, ox * nx2 + oy * ny2 + oz * nz2];
}

/** The direction (an angle from east to north) from one place to another, and how far it is. */
function towards(a, b) {
  const [ex, ez, nx, ny, nz] = compass(...a);
  const near = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return [Math.atan2(b[0] * nx + b[1] * ny + b[2] * nz, b[0] * ex + b[2] * ez), Math.acos(Math.min(near, 1))];
}

/** Which way is east (x and z, its y is 0) and which way is north (x, y and z), at a place on the ball. */
function compass(x, y, z) {
  const long = Math.sqrt(x * x + z * z) || 1;
  const [ex, ez] = [z / long, -x / long];
  return [ex, ez, y * ez, z * ex - x * ez, -y * ex];
}
