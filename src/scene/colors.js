// The light of the scene: the sun, the sky, and what they do to the clouds on
// the way down. The colors of the page itself are in settings.js.
import { Vector3 } from 'three';
import { curveThrough } from './curve.js';

/** A lamp of this color. */
export function lamp(hex, strength = 1) {
  return new Vector3(...[1, 3, 5].map((at) => {
    const shown = parseInt(hex.slice(at, at + 2), 16) / 255;
    return (shown <= 0.04045 ? shown / 12.92 : ((shown + 0.055) / 1.055) ** 2.4) * strength;
  }));
}

/** The light that ends up as this color on the screen. The other way round is `toScreen` in tone.glsl. */
export function lightFor(hex) {
  return new Vector3(...lamp(hex).toArray().map((shown) => {
    const rest = 0.180 - 0.142 * shown;
    return (2 * 0.304 * shown) / (rest + Math.sqrt(rest * rest + 4 * 0.304 * shown * (1 - shown)));
  }));
}

// One sun for everything: from the right, a little behind the viewer, about 30 degrees high.
export const sun = new Vector3(0.66, 0.52, 0.54).normalize();

// The sky on a clear, cold afternoon: how many degrees above the horizon, and which color it has there.
// Only the lowest few degrees have a breath of warmth. The scene shows it up to about 37 degrees, and never
// the sun's side itself, only up to halfway between the two.
export const skyAwayFromSun = [
  [0, '#C6D1D8'], [0.7, '#BDCDD9'], [1.5, '#AEC5D9'], [3, '#96B6D4'], [5, '#7BA3CA'],
  [8, '#618FC0'], [12, '#4E7DB4'], [18, '#3E6DA6'], [26, '#326099'], [37, '#28518A'], [90, '#1C3E72'],
];
export const skyNearSun = [
  [0, '#E2E4E1'], [0.7, '#DBE2E5'], [1.5, '#CFDCE5'], [3, '#BDD3E4'], [5, '#A4C3DF'],
  [8, '#8AB1D8'], [12, '#729DCB'], [18, '#5C8ABF'], [26, '#4A78B0'], [37, '#3B68A0'], [90, '#284F86'],
];

// How the light changes on the way down, from day to the darkness of space.
//   sunlight              what the lit side of a cloud gets
//   shadeHigh, shadeLow   what the shaded side gets from the sky, on top and in the folds
//   below, belowClouds    what shows through the gaps, and the faint lower layer in it
//   haze                  the air in front of clouds further away
//   veil                  how thick the haze in the gaps is
//   day                   1 while the day sky is in reach, 0 when it is gone
//   open                  0 while the sky hides the stars, 1 when nothing does
const stages = [
  {
    // Day, above the clouds and between their tops.
    at: 0,
    sunlight: lamp('#FFF4E8', 1.32),
    shadeHigh: lamp('#B9D0EC', 0.46),
    shadeLow: lamp('#93AED2', 0.25),
    below: lightFor('#36527D'),
    belowClouds: lightFor('#7C97B4'),
    haze: lightFor('#AFC4D6'),
    veil: 0.6,
    day: 1,
    open: 0,
  },
  {
    at: 0.20,
    sunlight: lamp('#FFF4E8', 1.28),
    shadeHigh: lamp('#B9D0EC', 0.44),
    shadeLow: lamp('#93AED2', 0.23),
    below: lightFor('#314C78'),
    belowClouds: lightFor('#7390AE'),
    haze: lightFor('#A3BBD0'),
    veil: 0.6,
    day: 1,
    open: 0,
  },
  {
    // Inside the clouds the sun grows weaker.
    at: 0.34,
    sunlight: lamp('#F8F2EE', 0.98),
    shadeHigh: lamp('#AAC6EA', 0.35),
    shadeLow: lamp('#84A1CB', 0.17),
    below: lightFor('#223B64'),
    belowClouds: lightFor('#54729A'),
    haze: lightFor('#7E9BBC'),
    veil: 0.55,
    day: 0.7,
    open: 0,
  },
  {
    // Below them: the blue of dusk.
    at: 0.45,
    sunlight: lamp('#D3E0F6', 0.48),
    shadeHigh: lamp('#8FB0E0', 0.21),
    shadeLow: lamp('#6A8ABF', 0.09),
    below: lightFor('#152745'),
    belowClouds: lightFor('#2D466E'),
    haze: lightFor('#456391'),
    veil: 0.45,
    day: 0.15,
    open: 0,
  },
  {
    at: 0.55,
    sunlight: lamp('#A9C1EE', 0.18),
    shadeHigh: lamp('#6E90CB', 0.09),
    shadeLow: lamp('#4E6DA8', 0.036),
    below: lightFor('#0C172E'),
    belowClouds: lightFor('#182948'),
    haze: lightFor('#20365C'),
    veil: 0.3,
    day: 0,
    open: 0,
  },
  {
    // Indigo, with the first stars.
    at: 0.65,
    sunlight: lamp('#8CA2DC', 0.055),
    shadeHigh: lamp('#5468AC', 0.028),
    shadeLow: lamp('#3B4C86', 0.011),
    below: lightFor('#070C1A'),
    belowClouds: lightFor('#0B1428'),
    haze: lightFor('#0D172E'),
    veil: 0.1,
    day: 0,
    open: 0.45,
  },
  {
    at: 0.75,
    sunlight: lamp('#7E8CD0', 0.02),
    shadeHigh: lamp('#4A5AA6', 0.01),
    shadeLow: lamp('#34437F', 0.005),
    below: lightFor('#05070F'),
    belowClouds: lightFor('#060912'),
    haze: lightFor('#060A14'),
    veil: 0,
    day: 0,
    open: 1,
  },
  {
    at: 0.82,
    sunlight: lamp('#7E8CD0', 0.01),
    shadeHigh: lamp('#4A5AA6', 0.005),
    shadeLow: lamp('#34437F', 0.0025),
    below: lightFor('#05060B'),
    belowClouds: lightFor('#05060B'),
    haze: lightFor('#05060B'),
    veil: 0,
    day: 0,
    open: 1,
  },
];

/** The same for every hundredth of the way, so that the light changes evenly and nowhere in steps. */
export const moments = everyStep(stages);

function everyStep(stages) {
  const last = Math.round(stages.at(-1).at * 100);
  const curves = Object.entries(stages[0]).filter(([name]) => name !== 'at').map(([name, first]) => {
    // Light changes evenly for the eye when its logarithm does.
    const curve = curveThrough(stages.map((stage) => [
      stage.at, first.isVector3 ? stage[name].toArray().map((part) => Math.log(Math.max(part, 1e-5))) : [stage[name]],
    ]));
    return [name, first.isVector3 ? (at) => new Vector3(...curve(at).map(Math.exp)) : (at) => curve(at)[0]];
  });
  return Array.from({ length: last + 1 }, (_, i) => ({
    at: i / 100, ...Object.fromEntries(curves.map(([name, curve]) => [name, curve(i / 100)])),
  }));
}
