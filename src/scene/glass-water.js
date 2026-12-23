// Where water sits on the glass: drops of all sizes and a few drips. Plain numbers,
// so that it needs no 3D library. Lengths count in letter heights, from the middle of the panel.

const BIGGEST = 6;          // radius of the biggest and the smallest drops, in grains
const SMALLEST = 0.8;
const DRIPS = 5;
const PATCHES = 48;         // how finely it is worked out where the glass is wetter and where drier

/** So many numbers belong to every spot: x, y, radius, wipes, long, angle, tip, sag. */
export const NUMBERS = 8;

/**
 * Lets water condense on a panel. `grain` is the measure for all sizes, about one pixel of the page.
 *
 * `spots` holds eight numbers for every spot, in the order in which they are drawn. First the places
 * where a drop has wiped the fog away: `wipes` says how much of it. Then the drops, with `wipes` at 0,
 * and their form: how long they are, the angle they lie at, how pointed they are at the top, how much they sag.
 * `patches` says from 0 to 255 how wet the glass is, as a small picture with `columns` and `rows`.
 */
export function condense({ width, height, grain, random }) {
  const wiped = [];
  const drops = [];
  const taken = new Taken(width, height, grain * 6);
  const patches = wetAndDry(width, height, random);

  runDown({ width, height, grain, random, wiped, drops, taken });

  for (let size = BIGGEST; size > SMALLEST; size *= 0.88) {
    // Many small drops, few big ones. Small ones gather where the glass is wet, big ones have dried up their surroundings.
    const tries = ((width * height) / grain ** 2) * 0.075 * size ** -3.1;
    const heavy = Math.min(size / BIGGEST, 1);
    const room = 1.12 + 0.3 * Math.min(size / 5, 1);
    for (let i = 0; i < tries; i += 1) {
      const across = random();
      const up = random();
      const wet = patches.at(across, up);
      if (random() > (size < 2.2 ? wet : 0.95 - 0.8 * wet)) continue;
      const x = (across - 0.5) * width;
      const y = (up - 0.5) * height;
      const radius = size * grain * (0.88 + 0.12 * random());
      if (!taken.free(x, y, radius)) continue;
      taken.add(x, y, radius * room);
      const angle = random() < 0.5 ? Math.PI / 2 + random() - 0.5 : random() * Math.PI;
      drops.push(x, y, radius, 0, (0.05 + 0.22 * heavy) * random(), angle, (random() - 0.35) * 0.16 * heavy, 0.10 + 0.30 * heavy);
      if (size > 1.7) wiped.push(x - radius * 0.18, y - radius * 0.14, radius * (room + 0.32), 0.75, 0, 0, 0, 0);
    }
  }

  const spots = new Float32Array(wiped.length + drops.length);
  spots.set(wiped);
  spots.set(drops, wiped.length);
  return { spots, patches };
}

/** Some drops grew too heavy and ran down. Behind them they left a clear trail with a few small drops in it. */
function runDown({ width, height, grain, random, wiped, drops, taken }) {
  for (let i = 0; i < DRIPS; i += 1) {
    // One in every stretch of the panel, so that they don't stand together.
    const start = ((i + 0.15 + 0.7 * random()) / DRIPS - 0.5) * width * 0.97;
    const top = height * (0.47 - 0.45 * random());
    const bottom = Math.max(top - height * (0.35 + 0.5 * random()), -height * (0.40 + 0.06 * random()));
    const thick = grain * (2.4 + 1.6 * random());
    const clear = 0.7 + 0.25 * random();
    const waves = [0.16, 0.045].map((length) => ({ length: length * (0.7 + 0.6 * random()), swing: length * 0.09 * random(), turn: random() * 6.28 }));
    const across = (y) => waves.reduce((x, { length, swing, turn }) => x + swing * Math.sin(y / length + turn), start);

    for (let y = top; y > bottom; y -= thick * 0.25) {
      const begun = Math.min((top - y) / (height * 0.10), 1);
      const radius = thick * (0.70 + 0.30 * begun + 0.16 * (random() - 0.5));
      wiped.push(across(y), y, radius, clear * begun, 0, 0, 0, 0);
      taken.add(across(y), y, radius);
    }
    for (let y = top - thick * 2; y > bottom + thick * 4; y -= thick * (1.5 + 9 * random() ** 2)) {
      const radius = thick * (0.18 + 0.42 * random() ** 2);
      drops.push(across(y) + (random() - 0.5) * thick * 0.7, y, radius, 0, 0.05 + 0.2 * random(), Math.PI / 2, 0.04, 0.25);
    }
    drops.push(across(bottom), bottom, thick * 1.35, 0, 0.17, Math.PI / 2, 0.08, 0.42);
    taken.add(across(bottom), bottom, thick * 1.7);
  }
}

/** Water never spreads evenly. Long and short waves in all directions make patches without any pattern. */
function wetAndDry(width, height, random) {
  const columns = PATCHES;
  const rows = Math.max(Math.round((PATCHES * height) / width), 2);
  const waves = Array.from({ length: 14 }, (_, i) => {
    const angle = random() * Math.PI * 2;
    const often = 1.5 * 1.28 ** i;
    return { x: Math.cos(angle) * often, y: Math.sin(angle) * often * 0.6, turn: random() * 6.28, high: often ** -0.45 };
  });
  const usual = Math.sqrt(waves.reduce((sum, { high }) => sum + high * high, 0) / 2);
  const picture = Uint8Array.from({ length: columns * rows }, (_, i) => {
    const x = ((i % columns) / columns) * width;
    const y = (Math.floor(i / columns) / rows) * height;
    const swell = waves.reduce((sum, wave) => sum + wave.high * Math.sin(x * wave.x + y * wave.y + wave.turn), 0) / usual;
    return 255 * Math.min(Math.max(0.45 + 0.38 * swell, 0.04), 1);
  });
  return {
    picture, columns, rows,
    at: (across, up) => picture[Math.floor(up * rows) * columns + Math.floor(across * columns)] / 255,
  };
}

/** Remembers which places are taken, sorted into cells, so that a new drop only has to look at its neighbors. */
class Taken {
  constructor(width, height, cell) {
    this.cell = cell;
    this.columns = Math.ceil(width / cell) + 4;
    this.rows = Math.ceil(height / cell) + 4;
    this.left = width / 2 + cell * 2;
    this.low = height / 2 + cell * 2;
    this.newest = new Int32Array(this.columns * this.rows).fill(-1);
    this.entries = [];        // x, y, radius, and where the one before it in the same cell stands
  }

  add(x, y, radius) {
    const { entries, newest, columns, rows, cell, left, low } = this;
    const right = Math.min(Math.floor((x + radius + left) / cell), columns - 1);
    const high = Math.min(Math.floor((y + radius + low) / cell), rows - 1);
    for (let row = Math.max(Math.floor((y - radius + low) / cell), 0); row <= high; row += 1) {
      for (let column = Math.max(Math.floor((x - radius + left) / cell), 0); column <= right; column += 1) {
        const at = row * columns + column;
        entries.push(x, y, radius, newest[at]);
        newest[at] = entries.length - 4;
      }
    }
  }

  free(x, y, radius) {
    const { entries, newest, columns, cell, left, low } = this;
    const right = Math.floor((x + radius + left) / cell);
    const high = Math.floor((y + radius + low) / cell);
    for (let row = Math.floor((y - radius + low) / cell); row <= high; row += 1) {
      for (let column = Math.floor((x - radius + left) / cell); column <= right; column += 1) {
        for (let i = newest[row * columns + column]; i >= 0; i = entries[i + 3]) {
          if ((entries[i] - x) ** 2 + (entries[i + 1] - y) ** 2 < (entries[i + 2] + radius) ** 2) return false;
        }
      }
    }
    return true;
  }
}
