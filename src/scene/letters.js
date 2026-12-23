// Draws the site's name into a picture that the title in the sky is made from.
// Red says where the letters are. Green says how far a spot is inside a letter,
// or outside if it is negative, which the 3D shape and its light need.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from 'three';

const EDGE = 0.22;      // the distances reach this far, in letter heights
const GAP = 0.20;       // between two lines, in letter heights
const PIXELS = 700000;  // enough for sharp edges, few enough to be quick

/** `box` is the room for the title in pixels. Sizes in the result count in letter heights of the smallest line. */
export function drawLetters({ text, font, box }) {
  const canvas = document.createElement('canvas');
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.font = font.replace('SIZE', '100px');
  const capital = pen.measureText('H').actualBoundingBoxAscent / 100;

  // Break the name into lines the way that gives the biggest letters.
  const { sizes, lines } = waysToBreak(text.split(/\s+/)).map((words) => layOut(words, box, capital, pen))
    .sort((a, b) => Math.min(...b.sizes) - Math.min(...a.sizes))[0];
  const small = Math.min(...sizes) * capital;
  const total = sizes.reduce((sum, size) => sum + size * capital, GAP * small * (lines.length - 1));

  const fine = Math.min(Math.max(Math.sqrt(PIXELS / (box.width * total)), 1), 2);
  const unit = small * fine;
  const margin = Math.ceil(unit * EDGE) + 2;
  canvas.width = Math.ceil(box.width * fine) + margin * 2;
  canvas.height = Math.ceil(total * fine) + margin * 2;
  let foot = margin;
  lines.forEach((line, i) => {
    foot += sizes[i] * capital * fine;
    pen.font = font.replace('SIZE', `${sizes[i] * fine}px`);
    pen.fillText(line, (canvas.width - pen.measureText(line).width) / 2, foot);
    foot += GAP * unit;
  });

  const { width, height } = canvas;
  const { data } = pen.getImageData(0, 0, width, height);
  const inside = new Float32Array(width * height);
  const outside = new Float32Array(width * height);
  for (let i = 0; i < inside.length; i += 1) {
    const ink = data[i * 4 + 3] / 255;
    inside[i] = ink === 1 ? 1e12 : Math.max(0, ink - 0.5) ** 2;
    outside[i] = ink === 0 ? 1e12 : Math.max(0, 0.5 - ink) ** 2;
  }
  distances(inside, width, height);
  distances(outside, width, height);

  const picture = new Uint16Array(width * height * 2);
  for (let i = 0; i < inside.length; i += 1) {
    const deep = (Math.sqrt(inside[i]) - Math.sqrt(outside[i])) / unit;
    // The first row of a picture is at the bottom.
    const at = ((height - 1 - Math.floor(i / width)) * width + (i % width)) * 2;
    picture[at] = DataUtils.toHalfFloat(data[i * 4 + 3] / 255);
    picture[at + 1] = DataUtils.toHalfFloat(Math.min(Math.max(deep, -EDGE), EDGE));
  }
  const texture = new DataTexture(picture, width, height, RGFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, width: width / unit, height: height / unit, tall: total / small, letter: small };
}

/** The size of every line. Short lines grow to fill the width, like on a poster. */
function layOut(lines, box, capital, pen) {
  const full = lines.map((line) => (box.width / pen.measureText(line).width) * 100);
  const smallest = Math.min(...full);
  const sizes = full.map((size) => Math.min(size, smallest * 2.2));
  const total = sizes.reduce((sum, size) => sum + size, GAP * smallest * (lines.length - 1)) * capital;
  const shrink = Math.min(box.height / total, 1);
  return { lines, sizes: sizes.map((size) => size * shrink) };
}

function waysToBreak(words) {
  if (words.length === 1) return [[words[0]]];
  const [first, ...others] = words;
  return waysToBreak(others).flatMap(([line, ...lines]) => [
    [`${first} ${line}`, ...lines],
    [first, line, ...lines],
  ]);
}

/** Turns "0 on the letter" into the squared distance to the nearest letter, first by columns, then by rows. */
function distances(grid, width, height) {
  const longest = Math.max(width, height);
  const line = new Float64Array(longest);
  const spots = new Int32Array(longest);
  const borders = new Float64Array(longest + 1);
  const pass = (start, stride, length) => {
    for (let i = 0; i < length; i += 1) line[i] = grid[start + i * stride];
    let k = 0;
    spots[0] = 0;
    borders[0] = -Infinity;
    borders[1] = Infinity;
    for (let i = 1; i < length; i += 1) {
      let cross;
      do {
        const spot = spots[k];
        cross = (line[i] - line[spot] + i * i - spot * spot) / (2 * (i - spot));
      } while (cross <= borders[k] && --k > -1);
      k += 1;
      spots[k] = i;
      borders[k] = cross;
      borders[k + 1] = Infinity;
    }
    k = 0;
    for (let i = 0; i < length; i += 1) {
      while (borders[k + 1] < i) k += 1;
      const off = i - spots[k];
      grid[start + i * stride] = line[spots[k]] + off * off;
    }
  };
  for (let x = 0; x < width; x += 1) pass(x, width, height);
  for (let y = 0; y < height; y += 1) pass(y * width, 1, width);
}
