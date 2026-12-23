// Where water sits on the glass: drops of all sizes and a few drips. Plain numbers,
// so that it needs no 3D library. Lengths count in letter heights, from the middle of the panel.

const BIGGEST = 5.2;        // radius of the biggest and the smallest drops, in grains
const SMALLEST = 0.85;
const USUAL = 3.0;          // drops larger than this are rare
const DRIPS = 5;
const PATCHES = 48;         // how finely it is worked out where the glass is wetter and where drier

/** So many numbers belong to every spot: x, y, radius, wipes, long, angle, tip, sag. */
export const NUMBERS = 8;

/**
 * Lets water condense on a panel. `grain` is the measure for all sizes, about one pixel of the page.
 * `hidden(x, y)` says whether something stands in front of a spot. Drips run where one can see them.
 *
 * `spots` holds eight numbers for every spot, in the order in which they are drawn. First the places
 * where a drop has wiped the fog away: `wipes` says how much of it. Then the drops, with `wipes` at 0,
 * and their form: how long they are, the angle they lie at, how pointed they are at the top, how much they sag.
 * `patches` says from 0 to 255 how wet the glass is, as a small picture with `columns` and `rows`.
 */
export function condense({ width, height, grain, random, hidden = () => false }) {
  const wiped = [];
  const drops = [];
  const taken = new Taken(width, height, grain * 6);
  const patches = wetAndDry(width, height, random);

  runDown({ width, height, grain, random, hidden, wiped, drops, taken });

  for (let size = BIGGEST; size > SMALLEST; size *= 0.88) {
    // Many small drops, few big ones. Small ones gather where the glass is wet, big ones have dried up their surroundings.
    const tries = ((width * height) / grain ** 2) * 0.013 * size ** -2.1 * Math.exp(-((size / USUAL) ** 2));
    const heavy = size / BIGGEST;
    const room = 1.12 + 0.3 * heavy;
    for (let i = 0; i < tries; i += 1) {
      const across = random();
      const up = random();
      const wet = patches.at(across, up);
      if (random() > (size < 1.9 ? wet : 0.95 - 0.8 * wet)) continue;
      const x = (across - 0.5) * width;
      const y = (up - 0.5) * height;
      const radius = size * grain * (0.88 + 0.12 * random());
      if (!taken.free(x, y, radius)) continue;
      taken.add(x, y, radius * room);
      const angle = random() < 0.5 ? Math.PI / 2 + random() - 0.5 : random() * Math.PI;
      drops.push(x, y, radius, 0, (0.04 + 0.24 * heavy) * random(), angle, (random() - 0.3) * 0.18 * heavy, 0.08 + 0.32 * heavy);
      if (size > 1.4) wiped.push(x - radius * 0.2, y - radius * 0.16, radius * (room + 0.4), 0.8, 0, 0, 0, 0);
    }
  }

  const spots = new Float32Array(wiped.length + drops.length);
  spots.set(wiped);
  spots.set(drops, wiped.length);
  return { spots, patches };
}

/** Some drops grew too heavy and ran down. Behind them they left a clear trail with ragged borders and a few small drops in it. */
function runDown({ width, height, grain, random, hidden, wiped, drops, taken }) {
  for (let i = 0; i < DRIPS; i += 1) {
    // One in every stretch of the panel, where the least of it is covered.
    const seen = (x) => Array.from({ length: 24 }, (_, step) => hidden(x, height * (0.45 - 0.9 * (step / 23)))).filter((covered) => !covered).length;
    const start = Array.from({ length: 6 }, () => ((i + 0.06 + 0.88 * random()) / DRIPS - 0.5) * width * 0.97)
      .reduce((best, x) => (seen(x) > seen(best) ? x : best));
    const top = height * (0.49 - 0.5 * random() ** 1.5);
    const bottom = Math.max(top - height * (0.4 + 0.5 * random()), -height * (0.36 + 0.10 * random()));
    const thick = grain * (2.4 + 1.8 * random());
    const clear = 0.6 + 0.35 * random();
    // It sways by about its own width, on every ten to twenty widths of its way.
    const waves = [[2.2 + 2.4 * random(), 0.4 + 0.8 * random()], [0.8 + 0.5 * random(), 0.12 + 0.12 * random()]]
      .map(([length, swing]) => ({ length: length * thick * 2, swing: swing * thick, turn: random() * 6.28 }));
    const across = (y) => waves.reduce((x, { length, swing, turn }) => x + swing * Math.sin(y / length + turn), start);
    wipe({ across, top, bottom, thick, clear });

    // Now and then a second one runs into it.
    if (i % 3 === 1) {
      const beside = thick * (random() < 0.5 ? -1 : 1) * (4 + 4 * random());
      const join = top - (top - bottom) * (0.35 + 0.25 * random());
      const from = join + height * (0.18 + 0.2 * random());
      wipe({
        across: (y) => across(y) + beside * Math.min(Math.max((y - join) / (height * 0.16), 0), 1) ** 0.7,
        top: Math.min(from, height * 0.49), bottom: join, thick: thick * 0.75, clear: clear * 0.8,
      });
    }

    for (let y = top - thick * 3; y > bottom + thick * 5; y -= thick * (1.5 + 8 * random() ** 2)) {
      const radius = Math.max(thick * (0.16 + 0.34 * random() ** 2), grain * 0.8);
      drops.push(across(y) + (random() - 0.5) * thick, y, radius, 0, 0.05 + 0.2 * random(), Math.PI / 2, 0.04, 0.25);
    }
    const last = Math.min(thick * 1.3, grain * BIGGEST);
    drops.push(across(bottom), bottom, last, 0, 0.18, Math.PI / 2, 0.09, 0.42);
    taken.add(across(bottom), bottom, last * 1.3);
  }

  function wipe({ across, top, bottom, thick, clear }) {
    const turn = random() * 6.28;
    for (let y = top; y > bottom; y -= thick * 0.3) {
      const way = (top - y) / (top - bottom);
      const broad = 1 + 0.28 * Math.sin(y / (thick * 4.1) + turn) + 0.2 * Math.sin(y / (thick * 1.7) + turn * 3);
      const radius = thick * (1.1 - 0.3 * way) * broad * (0.8 + 0.4 * random());
      const x = across(y) + (random() - 0.5) * thick * 0.45;
      wiped.push(x, y, radius, clear * Math.min((top - y) / (height * 0.08) + 0.1, 1), 0, 0, 0, 0);
      taken.add(x, y, radius);
      // Along its borders the mist has gathered into slightly larger drops.
      const side = random() < 0.5 ? -1 : 1;
      const small = grain * (0.8 + 0.8 * random() ** 2);
      const beside = x + side * (radius * 0.85 + small * (0.8 + random()));
      if (taken.free(beside, y, small)) {
        drops.push(beside, y, small, 0, 0.1 * random(), Math.PI / 2, 0, 0.15);
        taken.add(beside, y, small * 1.15);
      }
    }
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
