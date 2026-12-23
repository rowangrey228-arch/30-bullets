// Draws the site's name into a picture that the solid letters in the sky are made
// from. Red says where the letters are. Green says how far a spot is inside a letter,
// or outside if it is negative. Their shape, their light and their shadow need that.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from 'three';

// All in letter heights.
const REACH = 0.24;       // how far from a letter the distances go
const SPACING = 0.045;    // more room between the letters than in a text, because they are thick
const GAP = 0.44;         // between two lines
const PIXELS = 800000;    // enough for smooth edges, few enough to be quick

/** `box` is the room for the name in pixels. Sizes in the result count in letter heights. */
export function drawLetters({ text, font, box }) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.font = font.replace('SIZE', '100px');
  const capital = pen.measureText('H').actualBoundingBoxAscent;

  // Break the name into lines of one size, the way that gives the biggest letters.
  const { lines, letter } = waysToBreak(text.trim().split(/\s+/)).map((words) => {
    const lines = words.map((line) => setLine(line, pen, capital));
    const widest = Math.max(...lines.map(({ width }) => width));
    return { lines, letter: Math.min(box.width / widest, box.height / tallness(lines)) };
  }).sort((a, b) => b.letter - a.letter)[0];

  const over = Math.max(0, ...lines.map((line) => line.over));
  const wide = Math.max(...lines.map(({ width }) => width)) + REACH * 2;
  const high = tallness(lines) + (over + REACH) * 2;
  const unit = Math.min(letter * 2, Math.sqrt(PIXELS / (wide * high)));
  canvas.width = Math.ceil(wide * unit);
  canvas.height = Math.ceil(high * unit);
  pen.font = font.replace('SIZE', `${(unit / capital) * 100}px`);
  lines.forEach(({ letters, left, width }, i) => {
    const foot = canvas.height / 2 + (i + 1 + GAP * i - tallness(lines) / 2) * unit;
    for (const { sign, at } of letters) pen.fillText(sign, canvas.width / 2 + (at - left - width / 2) * unit, foot);
  });

  const { width, height } = canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const ink = new Uint8Array(width * height);
  for (let i = 0; i < ink.length; i += 1) ink[i] = data[i * 4 + 3];
  const inside = distances(ink, width, height, REACH * unit);
  const picture = new Uint16Array(width * height * 2);
  for (let i = 0; i < ink.length; i += 1) {
    // The first row of a picture is at the bottom.
    const at = ((height - 1 - Math.floor(i / width)) * width + (i % width)) * 2;
    picture[at] = DataUtils.toHalfFloat(ink[i] / 255);
    picture[at + 1] = DataUtils.toHalfFloat(inside[i] / unit);
  }
  const texture = new DataTexture(picture, width, height, RGFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, width: width / unit, height: height / unit, tall: tallness(lines), letter };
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
