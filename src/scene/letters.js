// Draws the words of the sign in the sky into one picture: the name, which becomes
// solid letters, and the small line that is printed on the glass under it. Red says
// where any of them are. Green says how far a spot is inside one of the solid
// letters, or outside if it is negative. Their shape, light and shadow need that.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from 'three';
import { lightAround } from './title-light.js';

// All in letter heights of the name.
const REACH = 0.24;       // how far from a letter the distances go
const SPACING = 0.045;    // more room between the letters than in a text, because they are thick
const GAP = 0.44;         // between two lines of the name
const UNDER = 0.50;       // from the name to the small line
const PIXELS = 1.2e6;     // enough for smooth edges, few enough to be quick
const DIMMER = 0.4;       // how brightly the small line shines, next to the letters

/**
 * `box` is the room for the words in pixels, and `line.size` the size of the small
 * line. Sizes in the result count in letter heights: those of the picture, how far
 * the feet of the name stand below its middle, and those of the picture of its light.
 */
export function drawLetters({ text, font, line, box }) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.font = font.replace('SIZE', '100px');
  const capital = pen.measureText('H').actualBoundingBoxAscent;

  // Break the name into lines of one size, the way that gives the biggest letters.
  const { lines, letter } = waysToBreak(text.trim().split(/\s+/)).map((words) => {
    const lines = words.map((each) => setLine(each, pen, capital));
    const widest = Math.max(...lines.map(({ width }) => width));
    return { lines, letter: Math.min(box.width / widest, box.height / tallness(lines)) };
  }).sort((a, b) => b.letter - a.letter)[0];
  const small = setSmall(line, box.width, pen);

  const over = Math.max(0, ...lines.map((each) => each.over));
  const wide = Math.max(...lines.map(({ width }) => width), small.width / letter) + REACH * 2;
  const foot = REACH + over + tallness(lines);
  const high = foot + Math.max(over, UNDER + small.height / letter) + REACH;
  const unit = Math.min(letter * 2, Math.sqrt(PIXELS / (wide * high)));
  canvas.width = Math.ceil(wide * unit);
  canvas.height = Math.ceil(high * unit);
  const { width, height } = canvas;
  pen.font = font.replace('SIZE', `${(unit / capital) * 100}px`);
  lines.forEach(({ letters, left, width: long }, i) => {
    const y = (foot - (lines.length - 1 - i) * (1 + GAP)) * unit;
    for (const { sign, at } of letters) pen.fillText(sign, width / 2 + (at - left - long / 2) * unit, y);
  });
  const ink = new Uint8Array(width * height);
  const read = () => {
    const { data } = pen.getImageData(0, 0, width, height);
    for (let i = 0; i < ink.length; i += 1) ink[i] = data[i * 4 + 3];
  };
  read();
  const inside = distances(ink, width, height, REACH * unit);
  const shines = Float32Array.from(ink, (each) => each / 255);

  const scale = unit / letter;
  pen.font = line.font.replace('SIZE', `${small.size * scale}px`);
  pen.textAlign = 'center';
  small.lines.forEach((words, i) => pen.fillText(words, width / 2, (foot + UNDER) * unit + (small.first + i * small.step) * scale));
  read();

  const picture = new Uint16Array(width * height * 2);
  for (let i = 0; i < ink.length; i += 1) {
    if (shines[i] === 0) shines[i] = (ink[i] / 255) * DIMMER;
    // The first row of a picture is at the bottom.
    const at = ((height - 1 - Math.floor(i / width)) * width + (i % width)) * 2;
    picture[at] = DataUtils.toHalfFloat(ink[i] / 255);
    picture[at + 1] = DataUtils.toHalfFloat(inside[i] / unit);
  }
  const texture = new DataTexture(picture, width, height, RGFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return {
    texture, letter, width: width / unit, height: height / unit, foot: foot - height / unit / 2,
    light: lightAround({ ink: shines, width, height, unit }),
  };
}

/** Breaks the small line where it has to, into lines of about the same length. All in pixels. */
function setSmall({ text, font, size }, room, pen) {
  pen.font = font.replace('SIZE', `${size}px`);
  const words = text.trim().split(/\s+/);
  const fill = (most) => words.slice(1).reduce((lines, word) => {
    const longer = `${lines.at(-1)} ${word}`;
    if (pen.measureText(longer).width > most) lines.push(word);
    else lines[lines.length - 1] = longer;
    return lines;
  }, [words[0]]);
  let lines = fill(room);
  for (let most = room; most > room / 2; most *= 0.97) {
    const next = fill(most);
    if (next.length > lines.length) break;
    lines = next;
  }
  const width = Math.max(...lines.map((each) => pen.measureText(each).width));
  const { actualBoundingBoxAscent: first } = pen.measureText('H');
  const { actualBoundingBoxDescent: tail } = pen.measureText('gp,');
  const step = size * 1.35;
  const fit = Math.min(1, room / width);     // only a single endless word is ever too wide
  return {
    lines, size: size * fit, width: width * fit, first: first * fit, step: step * fit,
    height: (first + step * (lines.length - 1) + tail) * fit,
  };
}

const tallness = (lines) => lines.length + GAP * (lines.length - 1);

/** Where each letter of a line goes, and how far they reach. */
function setLine(text, pen, capital) {
  // Letters that join up, as in Arabic, have to stay in one piece.
  const apart = /^(?:\p{Script=Latin}|\p{Script=Greek}|\p{Script=Cyrillic}|\P{L})+$/u.test(text);
  const signs = apart ? text.match(/\P{M}\p{M}*/gu) : [text];
  let x = 0;
  let left = Infinity;
  let right = -Infinity;
  let over = 0;
  const letters = signs.map((sign, i) => {
    const at = x / capital;
    const next = signs[i + 1];
    const size = pen.measureText(sign);
    if (sign.trim()) {
      left = Math.min(left, at - size.actualBoundingBoxLeft / capital);
      right = Math.max(right, at + size.actualBoundingBoxRight / capital);
      over = Math.max(over, size.actualBoundingBoxAscent / capital - 1, size.actualBoundingBoxDescent / capital);
    }
    // Measured together with the next one, so that pairs such as "LT" stay as close as the font wants them.
    x += next ? pen.measureText(sign + next).width - pen.measureText(next).width + SPACING * capital : 0;
    return { sign, at };
  });
  return { letters, left, width: right - left, over };
}

function waysToBreak(words) {
  if (words.length === 1) return [[words[0]]];
  const [first, ...others] = words;
  return waysToBreak(others).flatMap(([line, ...lines]) => [
    [`${first} ${line}`, ...lines],
    [first, line, ...lines],
  ]);
}

/**
 * How far the middle of every pixel is from the nearest edge, in pixels and exact
 * to a few hundredths, so that no edge looks jagged. Inside a letter is positive.
 */
export function distances(ink, width, height, reach) {
  // How much of a pixel and of its neighbours is covered says where exactly the
  // edge runs through it, and in which direction. Each time that is a short line.
  const pieceAt = new Int32Array(width * height);
  const pieces = [0, 0, 0, 0];
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const i = y * width + x;
      const here = ink[i];
      const left = ink[i - 1];
      const right = ink[i + 1];
      const above = ink[i - width];
      const under = ink[i + width];
      const other = 255 - here;
      if ((here === 0 || here === 255) && left !== other && right !== other && above !== other && under !== other) continue;
      const slant = ink[i + width + 1] - ink[i - width - 1];
      const slope = ink[i - width + 1] - ink[i + width - 1];
      const across = (right - left) * Math.SQRT2 + slant + slope;
      const down = (under - above) * Math.SQRT2 + slant - slope;
      const length = Math.hypot(across, down);
      if (length === 0) continue;
      const off = toEdge(Math.abs(across / length), Math.abs(down / length), here / 255);
      pieceAt[i] = pieces.length;
      pieces.push(x + (across / length) * off, y + (down / length) * off, across / length, down / length);
    }
  }

  // The nearest of these pixels: first in the same column, then in the whole picture.
  const NONE = 32767;
  const rows = new Int16Array(width * height);
  for (let x = 0; x < width; x += 1) {
    let last = NONE;
    for (let i = x, y = 0; y < height; i += width, y += 1) {
      if (pieceAt[i]) last = y;
      rows[i] = last;
    }
    last = NONE;
    for (let i = (height - 1) * width + x, y = height - 1; y >= 0; i -= width, y -= 1) {
      if (pieceAt[i]) last = y;
      if (last !== NONE && (rows[i] === NONE || last - y < y - rows[i])) rows[i] = last;
    }
  }
  const result = new Float32Array(width * height);
  const columns = new Int32Array(width);
  const lows = new Float64Array(width);
  const borders = new Float64Array(width);
  for (let y = 0; y < height; y += 1) {
    const start = y * width;
    let last = -1;
    for (let x = 0; x < width; x += 1) {
      const low = (rows[start + x] - y) ** 2;
      if (low > (reach + 1) ** 2) continue;
      let border = -Infinity;
      while (last >= 0) {
        const column = columns[last];
        border = (low - lows[last] + x * x - column * column) / (2 * (x - column));
        if (border > borders[last]) break;
        border = -Infinity;
        last -= 1;
      }
      last += 1;
      columns[last] = x;
      lows[last] = low;
      borders[last] = border;
    }
    for (let x = 0, k = 0; x < width; x += 1) {
      while (k < last && borders[k + 1] < x) k += 1;
      const near = last < 0 ? reach : toPieces(x, y, columns[k], rows[start + columns[k]]);
      result[start + x] = ink[start + x] > 127 ? near : -near;
    }
  }
  return result;

  /** From a pixel to the lines in and around the pixel found for it. */
  function toPieces(x, y, column, row) {
    let near = reach;
    const around = Math.abs(x - column) + Math.abs(y - row) < 9 ? 1 : 0;
    for (let v = row - around; v <= row + around; v += 1) {
      for (let u = column - around; u <= column + around; u += 1) {
        const piece = pieceAt[v * width + u];
        if (!piece) continue;
        const toX = x - pieces[piece];
        const toY = y - pieces[piece + 1];
        const straight = Math.abs(toX * pieces[piece + 2] + toY * pieces[piece + 3]);
        const past = Math.abs(toY * pieces[piece + 2] - toX * pieces[piece + 3]) - 0.7;
        near = Math.min(near, past > 0 ? Math.hypot(past, straight) : straight);
      }
    }
    return near;
  }
}

/** From the middle of a pixel to a straight edge that covers this share of it. `x` and `y` are its direction. */
function toEdge(x, y, share) {
  const long = Math.max(x, y);
  const short = Math.min(x, y);
  const corner = short / (2 * long);
  if (share < corner) return (long + short) / 2 - Math.sqrt(2 * long * short * share);
  if (share <= 1 - corner) return (0.5 - share) * long;
  return Math.sqrt(2 * long * short * (1 - share)) - (long + short) / 2;
}
