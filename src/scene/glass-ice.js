// How ice grows on the glass, the way it does on a window in a very cold night: in a few cold spots
// ferns start at the edge, creep inwards, bend, put out side branches, and stop where another one already is.
// Plain numbers, so that it needs no 3D library. Lengths count in letter heights, from the middle of the panel.
// Inside, everything counts in grains, about one pixel of the page.

const STEP = 1.5;             // how far a stem grows in one step
const CELL = 1.5;             // how finely it is remembered where ice already is
const SQUARE = 7;             // how many of these cells count together, to see where there is much ice and where little
const GAP = 3.4;              // from one side branch to the next
const SPLAY = 0.88;           // the angle between a stem and its branches. In ice it is about 60 degrees
const NUCLEI = 13;            // from one starting point on the edge to the next, on average
const LONGEST = 330;          // how far the longest ferns grow
const ISLANDS = 1 / 60000;    // how many of them there are further in, for each square grain

const NUMBERS = 8;            // so many belong to every blade
/**
 * Lets ice grow on a panel. `amount` is how much of it: 0 = none, 1 = normal, 2 = nearly everywhere.
 *
 * `blades` holds eight numbers for every blade of ice, in the order in which they grew. A blade is a piece of a stem or
 * a whole side branch: where it starts, the angle it leaves at, how long it is, how far it bends on its way, and how far
 * the fine barbs on both of its sides reach. Pieces of stems have none.
 * `cover` says from 0 to 255 how much ice is around each place, as a small picture with `columns` and `rows`.
 */
export function freeze({ width, height, grain, random, amount = 1 }) {
  const growth = new Growth(width / grain, height / grain, random);
  if (amount > 0) {
    growth.chooseSpots(amount);
    growth.sowEdges();
    growth.sowIslands(amount);
    growth.run();
    growth.fillGaps();
  }
  const blades = Float32Array.from(growth.blades);
  for (let i = 0; i < blades.length; i += NUMBERS) {
    for (const at of [0, 1, 3, 5, 6, 7]) blades[i + at] *= grain;
  }
  return { blades, cover: growth.cover() };
}

class Growth {
  constructor(width, height, random) {
    Object.assign(this, { width, height, random });
    this.columns = Math.ceil(width / CELL) + 2;
    this.rows = Math.ceil(height / CELL) + 2;
    this.ice = new Int32Array(this.columns * this.rows);   // who is there. 0 = nobody yet
    this.stems = [];
    this.branches = [];
    this.blades = [];
    this.names = 0;
    this.spots = [];
  }

  /** The coldest spots: the corners, most of all the lower ones, and some places along the edge. */
  chooseSpots(amount) {
    const { width, height, random } = this;
    const around = 2 * (width + height);
    const add = (way, strength, size) => this.spots.push({ way, strength: strength * amount ** 0.5, size: size * amount });
    const corner = Math.min(width, height, 340);
    add(0, 0.95, corner * 0.55);
    add(width, 1, corner * 0.6);
    add(width + height, 0.85, corner * 0.5);
    add(2 * width + height, 0.75, corner * 0.4);
    for (let way = 370; way < around; way += 300 + 370 * random()) add(way, 0.35 + 0.5 * random(), corner * (0.12 + 0.2 * random()));
  }

  /** How cold it is after so much of the way around the edge, from 0 to 1. */
  coldAt(way) {
    const around = 2 * (this.width + this.height);
    return Math.min(this.spots.reduce((coldest, { way: middle, strength, size }) => {
      const apart = Math.abs(way - middle);
      return Math.max(coldest, strength * Math.exp(-((Math.min(apart, around - apart) / size) ** 2)));
    }, 0), 1);
  }

  /** Ferns start along the edges, most of them small. The strongest start first and win the most room. */
  sowEdges() {
    const { width, height, random } = this;
    const around = 2 * (width + height);
    for (let way = 0; way < around; way += NUCLEI * (0.4 + 1.2 * random())) {
      const cold = this.coldAt(way);
      if (cold < 0.12) continue;
      const [x, y, inward] = this.onEdge(way);
      const strength = cold * random() ** 2;
      const stems = random() < 0.45 ? 1 : 2 + Math.floor(random() * 2);
      for (let i = 0; i < stems; i += 1) {
        const fan = stems === 1 ? 0 : (i / (stems - 1) - 0.5) * 1.7;
        this.sow({
          x, y,
          angle: inward + fan + (random() - 0.5) * 1.3,
          length: 10 * cold + LONGEST * strength * (0.6 + 0.4 * random()),
          wait: Math.floor((1 - Math.min(strength * 1.4, 1)) * 150 + random() * 14),
        });
      }
    }
  }

  /** Out on the open glass ice starts at a few specks of dust. No two of these islands are alike, and none is complete. */
  sowIslands(amount) {
    const { width, height, random } = this;
    for (let i = 0; i < Math.round(width * height * ISLANDS * amount); i += 1) {
      const x = (random() - 0.5) * width * 0.86;
      const y = (random() - 0.5) * height * 0.8;
      const turned = random() * Math.PI;
      const size = 14 + 50 * random() ** 2;
      const wait = Math.floor(20 + 70 * random());
      for (let arm = 0; arm < 6; arm += 1) {
        if (random() < 0.38) continue;
        this.sow({ x, y, angle: turned + (arm * Math.PI) / 3 + (random() - 0.5) * 0.3, length: size * (0.25 + random()), wait: wait + Math.floor(random() * 10) });
      }
    }
  }

  /** Between the ferns the glass is covered with short needles, thinner and fainter. */
  fillGaps() {
    const { width, height, random } = this;
    const around = 2 * (width + height);
    for (let i = 0; i < around * 6; i += 1) {
      const way = random() * around;
      if (random() > this.coldAt(way) * 1.3) continue;
      const [x0, y0, inward] = this.onEdge(way);
      const deep = 40 * random() ** 2;
      const x = x0 + Math.cos(inward) * deep;
      const y = y0 + Math.sin(inward) * deep;
      if (this.taken(x, y, {})) continue;
      const angle = inward + (random() - 0.5) * 2.6;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const most = 4 + 16 * random() ** 2;
      let long = 0;
      while (long < most && this.onGlass(x + cos * (long + 2), y + sin * (long + 2)) && !this.taken(x + cos * (long + 2), y + sin * (long + 2), {})) long += CELL;
      if (long < 3) continue;
      this.names += 1;
      for (let along = 0; along <= long; along += CELL) this.take(x + cos * along, y + sin * along, this.names);
      this.blades.push(x, y, angle, long, (random() - 0.5) * 0.5, 2.2, 0.32, 0.1);
    }
  }

  /** The place on the edge after so much of the way around it, and the direction in which the glass lies. */
  onEdge(way) {
    const { width, height } = this;
    if (way < width) return [way - width / 2, -height / 2, Math.PI / 2];
    if (way < width + height) return [width / 2, way - width - height / 2, Math.PI];
    if (way < 2 * width + height) return [width * 1.5 + height - way, height / 2, -Math.PI / 2];
    return [-width / 2, height * 1.5 + 2 * width - way, 0];
  }

  sow({ x, y, angle, length, wait, level = 0, parent = 0, turn }) {
    const { random } = this;
    const curl = 0.0018 + 0.0085 * random() ** 1.4;
    const gap = GAP * (0.75 + 0.7 * random() ** 1.5);
    this.names += 1;
    this.stems.push({
      x, y, angle, length, wait, level, parent,
      name: this.names,
      grown: 0,
      turn: turn ?? curl * (random() < 0.5 ? -1 : 1),
      gap,
      next: gap * (0.5 + random()),
      splay: SPLAY * (0.75 + 0.35 * random()),
      lean: 0.006 + 0.016 * random(),
      thick: 0.6 + Math.min(length / 160, 1) * 0.8,
      wide: Math.min(8 + length * 0.22, 52) * (0.6 + 0.6 * random()),
      piece: { x, y, angle, grown: 0 },
    });
  }

  run() {
    let growing = true;
    for (let time = 0; growing && time < 900; time += 1) {
      growing = false;
      // Stems that start while this one grows are looked after from the next step on.
      const { length } = this.stems;
      for (let i = 0; i < length; i += 1) {
        const stem = this.stems[i];
        if (stem.done) continue;
        growing = true;
        if (stem.wait > 0) stem.wait -= 1;
        else this.growStem(stem);
      }
      let kept = 0;
      for (const branch of this.branches) {
        if (this.growBranch(branch)) this.branches[kept++] = branch;
        else this.finishBranch(branch);
      }
      this.branches.length = kept;
      if (kept) growing = true;
    }
    this.branches.forEach((branch) => this.finishBranch(branch));
  }

  growStem(stem) {
    const { random } = this;
    if (stem.grown === 0 && this.taken(stem.x, stem.y, stem)) { stem.done = true; return; }
    // It bends a little more with time, swings, and gives way when something is in front of it.
    stem.turn = stem.turn * 1.004 + (random() - 0.5) * 0.0018;
    const ahead = 9;
    const left = this.taken(stem.x + Math.cos(stem.angle + 0.6) * ahead, stem.y + Math.sin(stem.angle + 0.6) * ahead, stem);
    const right = this.taken(stem.x + Math.cos(stem.angle - 0.6) * ahead, stem.y + Math.sin(stem.angle - 0.6) * ahead, stem);
    if (left !== right) stem.angle += left ? -0.05 : 0.05;
    stem.angle += stem.turn * STEP;
    const x = stem.x + Math.cos(stem.angle) * STEP;
    const y = stem.y + Math.sin(stem.angle) * STEP;
    const near = stem.grown < 6 ? 2.5 : 5;
    const blocked = this.taken(x + Math.cos(stem.angle) * near, y + Math.sin(stem.angle) * near, stem) || !this.onGlass(x, y);
    if (blocked || stem.grown >= stem.length) {
      this.finishPiece(stem, true);
      stem.done = true;
      return;
    }
    stem.x = x;
    stem.y = y;
    stem.grown += STEP;
    this.take(x, y, stem.name);
    if (stem.grown - stem.piece.grown > 11) this.finishPiece(stem, false);

    stem.next -= STEP;
    if (stem.next > 0) return;
    stem.next += stem.gap * (0.8 + 0.4 * random());
    for (const side of [-1, 1]) this.putOut(stem, side);
  }

  /** A stem puts out a side branch. Now and then one of them grows into a stem of its own. */
  putOut(stem, side) {
    const { random } = this;
    const angle = stem.angle + side * stem.splay * (0.92 + 0.16 * random());
    const left = stem.length - stem.grown;
    if (stem.level < 2 && left > 26 && stem.grown > 10 && random() < (stem.level ? 0.03 : 0.085)) {
      this.sow({ x: stem.x, y: stem.y, angle: stem.angle + side * 0.65, length: left * (0.4 + 0.5 * random()), wait: 0, level: stem.level + 1, parent: stem.name, turn: stem.turn * 0.8 - side * 0.002 });
      return;
    }
    this.names += 1;
    this.branches.push({
      x0: stem.x, y0: stem.y, x: stem.x, y: stem.y, start: angle, angle, stem,
      name: this.names,
      grown: 0,
      // Branches lean forward, towards the tip of the fern, and follow its bend.
      turn: -side * stem.lean * (0.7 + 0.6 * random()) + stem.turn * 0.6,
      speed: STEP * (0.42 + 0.16 * random()),
      length: stem.wide * (0.75 + 0.35 * random()),
      rest: 12,
    });
  }

  /** One step of a branch. Says whether it goes on growing. */
  growBranch(branch) {
    if (branch.stem.done && (branch.rest -= 1) < 0) return false;
    if (branch.grown >= branch.length) return false;
    const angle = branch.angle + branch.turn * branch.speed;
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const x = branch.x + cos * branch.speed;
    const y = branch.y + sin * branch.speed;
    if (!this.onGlass(x, y)) return false;
    if (branch.grown > 2.5) {
      for (const [ahead, aside] of [[2.6, 0], [1.8, 1.2], [1.8, -1.2]]) {
        if (this.taken(x + cos * ahead - sin * aside, y + sin * ahead + cos * aside, branch)) return false;
      }
    }
    Object.assign(branch, { x, y, angle });
    branch.grown += branch.speed;
    this.take(x, y, branch.name);
    return true;
  }

  finishBranch({ x0, y0, start, angle, grown, stem }) {
    if (grown < 2.5) return;
    this.blades.push(x0, y0, start, grown, angle - start, stem.gap * 0.62, 0.42 + 0.2 * stem.thick, 0.1);
  }

  finishPiece(stem, last) {
    const { piece } = stem;
    const long = Math.hypot(stem.x - piece.x, stem.y - piece.y);
    if (long > 0.1) {
      const left = (grown) => stem.thick * Math.max(1 - grown / (stem.length + 8), 0.12) ** 0.6;
      const start = Math.atan2(stem.y - piece.y, stem.x - piece.x) - (stem.angle - piece.angle) / 2;
      this.blades.push(piece.x, piece.y, start, long, stem.angle - piece.angle, 0, left(piece.grown), last ? 0.15 : left(stem.grown));
    }
    stem.piece = { x: stem.x, y: stem.y, angle: stem.angle, grown: stem.grown };
  }

  /** Counts the ice in squares of a few cells and lets it fade out around it. */
  cover() {
    const across = Math.ceil(this.columns / SQUARE), up = Math.ceil(this.rows / SQUARE);
    let picture = new Float32Array(across * up);
    this.ice.forEach((there, i) => {
      if (there) picture[Math.floor(Math.floor(i / this.columns) / SQUARE) * across + Math.floor((i % this.columns) / SQUARE)] += 3 / SQUARE ** 2;
    });
    for (let round = 0; round < 2; round += 1) {
      const from = picture.map((ice) => Math.min(ice, 1));
      const get = (x, y) => from[Math.min(Math.max(y, 0), up - 1) * across + Math.min(Math.max(x, 0), across - 1)];
      picture = from.map((_, i) => {
        const x = i % across, y = Math.floor(i / across);
        let sum = 0;
        for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) sum += get(x + dx, y + dy);
        return sum / 9;
      });
    }
    return {
      picture: Uint8Array.from(picture, (ice) => ice * 255), columns: across, rows: up,
      at: (x, y) => picture[Math.min(Math.floor(y * up), up - 1) * across + Math.min(Math.floor(x * across), across - 1)],
    };
  }

  onGlass(x, y) {
    return Math.abs(x) <= this.width / 2 && Math.abs(y) <= this.height / 2;
  }

  cell(x, y) {
    return Math.floor((y + this.height / 2) / CELL + 1) * this.columns + Math.floor((x + this.width / 2) / CELL + 1);
  }

  /** Whether other ice is already there. What a stem or a branch grew out of does not count. */
  taken(x, y, { name, parent, stem }) {
    if (!this.onGlass(x, y)) return false;
    const there = this.ice[this.cell(x, y)];
    return there !== 0 && there !== name && there !== (parent ?? stem?.name);
  }

  take(x, y, name) {
    this.ice[this.cell(x, y)] = name;
  }
}
