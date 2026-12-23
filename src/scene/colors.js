// Every color of the sky, the clouds and the galaxy. The colors of the page
// itself are in settings.js.
import { Vector3 } from 'three';

/** A lamp of this color. */
export function lamp(hex, strength = 1) {
  return new Vector3(...[1, 3, 5].map((at) => {
    const shown = parseInt(hex.slice(at, at + 2), 16) / 255;
    return (shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4) * strength;
  }));
}

/** The light that ends up as this color on the screen. The other way round is in backdrop.glsl. */
export function lightFor(hex) {
  return new Vector3(...lamp(hex).toArray().map((part) => -Math.log(1 - Math.min(part, 0.985))));
}

// The sunset, from the horizon up: `up` is 0 at the horizon and 1 straight above.
export const skyNearSun = [
  { up: 0.00, color: '#FFDDAE' },
  { up: 0.03, color: '#FBC491' },
  { up: 0.065, color: '#E7A184' },
  { up: 0.10, color: '#BB898A' },
  { up: 0.14, color: '#827D98' },
  { up: 0.19, color: '#556488' },
  { up: 0.32, color: '#33456A' },
  { up: 0.60, color: '#1C2A47' },
];
export const skyAwayFromSun = [
  { up: 0.00, color: '#E8B295' },
  { up: 0.03, color: '#D89E8C' },
  { up: 0.065, color: '#B38A91' },
  { up: 0.10, color: '#877F99' },
  { up: 0.14, color: '#626E8F' },
  { up: 0.19, color: '#46587D' },
  { up: 0.32, color: '#2B3C5F' },
  { up: 0.60, color: '#18253F' },
];

export const sunGlow = '#FFC58A';

// How the light changes on the way down, from sunset to the darkness of space.
//   sunlight              what the lit side of a cloud gets
//   shadeHigh, shadeLow   what the shaded side gets from the sky, on top and in the folds
//   below, belowClouds    what shows through the gaps, and the faint lower layer in it
//   haze                  the air in front of clouds further away
//   veil                  how thick the haze in the gaps is
//   day                   1 while the sunset is in reach, 0 when it is gone
//   open                  0 while the sky hides the stars, 1 when nothing does
export const moments = [
  {
    at: 0,
    sunlight: lamp('#FFBF94', 1.9),
    shadeHigh: lamp('#6F8CD0', 0.40),
    shadeLow: lamp('#5A70B4', 0.15),
    below: lightFor('#33446C'),
    belowClouds: lightFor('#52628C'),
    haze: lightFor('#8A8BA6'),
    veil: 0.75,
    day: 1,
    open: 0,
  },
  {
    at: 0.26,
    sunlight: lamp('#FFB493', 1.5),
    shadeHigh: lamp('#6C82C4', 0.36),
    shadeLow: lamp('#5066A8', 0.13),
    below: lightFor('#2A3A62'),
    belowClouds: lightFor('#42527E'),
    haze: lightFor('#62698F'),
    veil: 0.6,
    day: 0.85,
    open: 0,
  },
  {
    at: 0.44,
    sunlight: lamp('#C99AB4', 0.7),
    shadeHigh: lamp('#5C6FB8', 0.24),
    shadeLow: lamp('#43569A', 0.08),
    below: lightFor('#171F3E'),
    belowClouds: lightFor('#222C52'),
    haze: lightFor('#2A3259'),
    veil: 0.35,
    day: 0,
    open: 0.35,
  },
  {
    at: 0.62,
    sunlight: lamp('#7E8CD0', 0.16),
    shadeHigh: lamp('#4A5AA6', 0.07),
    shadeLow: lamp('#34437F', 0.03),
    below: lightFor('#070A16'),
    belowClouds: lightFor('#0A0E1E'),
    haze: lightFor('#0B0F20'),
    veil: 0,
    day: 0,
    open: 1,
  },
  {
    at: 0.80,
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

// The metal letters of the title, and the light that falls on them.
export const title = {
  titleHead: lightFor('#F0D3AE'),
  titleFoot: lightFor('#FFF1D6'),
  titleMetal: lamp('#FFDDAA', 1.25),
  titleSky: lightFor('#D9BFB4'),
  titleClouds: lightFor('#FFEFD6'),
  titleGold: lightFor('#D98A45'),
  titleShade: lightFor('#4A3440'),
};

export const galaxy = {
  oldStars: lamp('#FFCE93', 1),
  youngStars: lamp('#A9C1F5', 0.55),
  discGlow: lamp('#C3B4C0', 0.35),
  redGas: lamp('#FF7F92', 0.55),
  core: lamp('#FFE2B4', 1),
  coreEdge: lamp('#F2A765', 1),
  nebulaWarm: lamp('#8A5A48', 1),
  nebulaCool: lamp('#3A5488', 1),
};

// From warm to cool, as parts from 0 to 1.
export const starColors = ['#FFC58E', '#FFE3C2', '#FFF6EA', '#E6EDFF', '#B9CDFF'].map((hex) => (
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
));
