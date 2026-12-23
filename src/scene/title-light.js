// The light of the glowing letters, worked out once for their exact shape: how much
// of it hangs in the cold air around them (red), and how much falls on the glass
// behind them (green). Both spread in soft circles, from tight and strong to wide and faint.
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, RGFormat } from 'three';

const FAR = 3.4;          // how far the light is followed, in letter heights
const FINE = 25;          // pixels in a letter height
const PIXELS = 1.2e5;     // not more than this in the whole picture
const SOFT = 1.7;         // how wide the smallest circle is, in pixels. Every next one is twice as wide

// How the light divides among the circles, from the smallest to the widest.
const AIR = [0.32, 0.24, 0.17, 0.12, 0.09, 0.06];
const GLASS = [0.44, 0.27, 0.16, 0.08, 0.035, 0.015];

/** `ink` is a picture of what shines, from 0 to 1, with `unit` pixels in a letter height. */
export function lightAround({ ink, width, height, unit }) {
  const wide = width / unit + FAR * 2;
  const high = height / unit + FAR * 2;
  const fine = Math.min(FINE, Math.sqrt(PIXELS / (wide * high)));
  const whole = 2 ** (AIR.length - 1);     // so that it can be halved again and again
  const lamp = picture(...[wide, high].map((side) => Math.ceil((side * fine) / whole) * whole));

  // The letters themselves, small.
  const shrink = fine / unit;
  const left = (lamp.width - width * shrink) / 2;
  const top = (lamp.height - height * shrink) / 2;
  for (let i = 0; i < ink.length; i += 1) {
    if (ink[i] === 0) continue;
    const x = Math.floor(left + ((i % width) + 0.5) * shrink);
    const y = Math.floor(top + (Math.floor(i / width) + 0.5) * shrink);
    lamp.data[y * lamp.width + x] += ink[i] * shrink * shrink;
  }

  const circles = [];
  for (let last = lamp; circles.length < AIR.length; last = half(circles.at(-1))) circles.push(blur(last));
  const [air, glass] = [AIR, GLASS].map((shares) => circles.reduceRight((wider, circle, i) => {
    const sum = wider ? twice(wider) : picture(circle.width, circle.height);
    for (let k = 0; k < sum.data.length; k += 1) sum.data[k] += circle.data[k] * shares[i];
    return sum;
  }, null));

  const light = new Uint16Array(lamp.data.length * 2);
  for (let i = 0; i < lamp.data.length; i += 1) {
    const x = i % lamp.width;
    const y = Math.floor(i / lamp.width);
    // It fades out before the border of the picture. The first row of a picture is at the bottom.
    const edge = Math.min(x + 0.5, lamp.width - x - 0.5, y + 0.5, lamp.height - y - 0.5) / (FAR * fine * 0.8);
    const fade = edge < 1 ? edge * edge * (3 - 2 * edge) : 1;
    const at = ((lamp.height - 1 - y) * lamp.width + x) * 2;
    light[at] = DataUtils.toHalfFloat(air.data[i] * fade);
    light[at + 1] = DataUtils.toHalfFloat(glass.data[i] * fade);
  }
  const texture = new DataTexture(light, lamp.width, lamp.height, RGFormat, HalfFloatType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return { texture, width: lamp.width / fine, height: lamp.height / fine };
}

const picture = (width, height) => ({ data: new Float32Array(width * height), width, height });

/** Every spot becomes a soft circle. */
function blur({ data, width, height }) {
  const reach = Math.ceil(SOFT * 3);
  const shares = Array.from({ length: reach + 1 }, (_, i) => Math.exp(-(i * i) / (2 * SOFT * SOFT)));
  const sum = shares.reduce((all, each) => all + each * 2, -1);
  const across = picture(width, height);
  const both = picture(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      let light = 0;
      for (let k = Math.max(-reach, -x); k <= Math.min(reach, width - 1 - x); k += 1) light += data[y * width + x + k] * shares[Math.abs(k)];
      across.data[y * width + x] = light / sum;
    }
  }
  for (let y = 0; y < height; y += 1) {
    for (let k = Math.max(-reach, -y); k <= Math.min(reach, height - 1 - y); k += 1) {
      const part = shares[Math.abs(k)] / sum;
      for (let x = 0; x < width; x += 1) both.data[y * width + x] += across.data[(y + k) * width + x] * part;
    }
  }
  return both;
}

/** The same picture with half as many pixels in both directions. */
function half({ data, width, height }) {
  const small = picture(width / 2, height / 2);
  for (let i = 0; i < data.length; i += 1) small.data[(Math.floor(i / width) >> 1) * small.width + ((i % width) >> 1)] += data[i] / 4;
  return small;
}

/** And with twice as many, with soft steps in between. */
function twice({ data, width, height }) {
  const big = picture(width * 2, height * 2);
  for (let i = 0; i < big.data.length; i += 1) {
    const x = i % big.width;
    const y = Math.floor(i / big.width);
    const [column, row] = [x >> 1, y >> 1];
    const beside = Math.min(Math.max(column + (x & 1) * 2 - 1, 0), width - 1);
    const above = Math.min(Math.max(row + (y & 1) * 2 - 1, 0), height - 1) * width;
    big.data[i] = (data[row * width + column] * 9 + data[row * width + beside] * 3 + data[above + column] * 3 + data[above + beside]) / 16;
  }
  return big;
}
