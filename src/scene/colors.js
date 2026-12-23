// The light of the scene: the sun, the sky, and what they do to the clouds on
// the way down. The colors of the page itself are in settings.js.
import { Vector3 } from 'three';

/** A lamp of this color. */
export function lamp(hex, strength = 1) {
  return new Vector3(...[1, 3, 5].map((at) => {
    const shown = parseInt(hex.slice(at, at + 2), 16) / 255;
    return (shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4) * strength;
  }));
}

/** The light that ends up as this color on the screen. The other way round is in tone.glsl. */
export function lightFor(hex) {
  return new Vector3(...lamp(hex).toArray().map((part) => -Math.log(1 - Math.min(part, 0.985))));
}

// One sun for everything: from the right, a little behind the viewer, about 30 degrees high.
export const sun = new Vector3(0.66, 0.52, 0.54).normalize();

// The sky, from the horizon up: `up` is 0 at the horizon and 1 straight above.
export const skyNearSun = [
  { up: 0.00, color: '#E9E4DA' },
  { up: 0.03, color: '#DCE2E4' },
  { up: 0.065, color: '#CADAE5' },
  { up: 0.10, color: '#B9D0E3' },
  { up: 0.14, color: '#A6C5E0' },
  { up: 0.19, color: '#90B7DB' },
  { up: 0.32, color: '#669BCD' },
  { up: 0.60, color: '#3F76B1' },
];
export const skyAwayFromSun = [
  { up: 0.00, color: '#DCDEDC' },
  { up: 0.03, color: '#CEDAE2' },
  { up: 0.065, color: '#BCD0E1' },
  { up: 0.10, color: '#AAC6DF' },
  { up: 0.14, color: '#96BADB' },
  { up: 0.19, color: '#80ABD5' },
  { up: 0.32, color: '#568DC3' },
  { up: 0.60, color: '#3469A5' },
];

// How the light changes on the way down, from day to the darkness of space.
//   sunlight              what the lit side of a cloud gets
//   shadeHigh, shadeLow   what the shaded side gets from the sky, on top and in the folds
//   below, belowClouds    what shows through the gaps, and the faint lower layer in it
//   haze                  the air in front of clouds further away
//   veil                  how thick the haze in the gaps is
//   day                   1 while the day sky is in reach, 0 when it is gone
//   open                  0 while the sky hides the stars, 1 when nothing does
export const moments = [
  {
    at: 0,
    sunlight: lamp('#FFF4E6', 2.6),
    shadeHigh: lamp('#A9C6E8', 0.80),
    shadeLow: lamp('#7F9CC4', 0.42),
    below: lightFor('#4F7FAF'),
    belowClouds: lightFor('#8FB2D0'),
    haze: lightFor('#B4CCE0'),
    veil: 0.6,
    day: 1,
    open: 0,
  },
  {
    at: 0.30,
    sunlight: lamp('#FFF4E6', 2.3),
    shadeHigh: lamp('#A3C0E4', 0.72),
    shadeLow: lamp('#7793BE', 0.36),
    below: lightFor('#3F6C9E'),
    belowClouds: lightFor('#7A9FC2'),
    haze: lightFor('#9DB9D3'),
    veil: 0.55,
    day: 0.9,
    open: 0,
  },
  {
    at: 0.50,
    sunlight: lamp('#D9DDF2', 0.9),
    shadeHigh: lamp('#7C98CC', 0.34),
    shadeLow: lamp('#54709F', 0.14),
    below: lightFor('#1E3357'),
    belowClouds: lightFor('#34507A'),
    haze: lightFor('#3E587F'),
    veil: 0.35,
    day: 0,
    open: 0.3,
  },
  {
    at: 0.66,
    sunlight: lamp('#8E9CD6', 0.18),
    shadeHigh: lamp('#4A5AA6', 0.08),
    shadeLow: lamp('#34437F', 0.03),
    below: lightFor('#080C1A'),
    belowClouds: lightFor('#0C1224'),
    haze: lightFor('#0D1326'),
    veil: 0,
    day: 0,
    open: 1,
  },
  {
    at: 0.82,
    sunlight: lamp('#7E8CD0', 0.04),
    shadeHigh: lamp('#4A5AA6', 0.02),
    shadeLow: lamp('#34437F', 0.01),
    below: lightFor('#05060B'),
    belowClouds: lightFor('#05060B'),
    haze: lightFor('#05060B'),
    veil: 0,
    day: 0,
    open: 1,
  },
];
