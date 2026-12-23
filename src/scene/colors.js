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
  [0, '#BCC9D3'], [0.7, '#B5C7D6'], [1.5, '#ABC2D7'], [3, '#99B8D5'], [5, '#83AAD0'],
  [8, '#6998C8'], [12, '#5388BD'], [18, '#437AB4'], [26, '#376EAA'], [37, '#2E629E'], [90, '#235288'],
];
export const skyNearSun = [
  [0, '#DEDDD8'], [0.7, '#D7DCDF'], [1.5, '#CCDAE4'], [3, '#BED4E6'], [5, '#ADCBE3'],
  [8, '#96BBDD'], [12, '#80ABD6'], [18, '#6B9ACC'], [26, '#5A8BC2'], [37, '#4A7CB6'], [90, '#35659D'],
];

// How the light changes on the way down, from day to the darkness of space.
//   sunlight              what the lit side of a cloud gets
//   shadeHigh, shadeLow   what the shaded side gets from the sky, on top and in the folds
//   haze                  the air in front of clouds further away
//   below, belowClouds    what shows through the gaps, straight down, and the clouds deep down in it
//   dusk                  the light along the horizon once the day is out of reach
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
    haze: lightFor('#A9BFD1'),
    below: lightFor('#26375A'),
    belowClouds: lightFor('#7A8CA6'),
    dusk: lightFor('#6F8FB4'),
    veil: 0.6,
    day: 1,
    open: 0,
  },
  {
    at: 0.22,
    sunlight: lamp('#FFF4E8', 1.28),
    shadeHigh: lamp('#B9D0EC', 0.44),
    shadeLow: lamp('#93AED2', 0.23),
    haze: lightFor('#9BB3C9'),
    below: lightFor('#223252'),
    belowClouds: lightFor('#6D809B'),
    dusk: lightFor('#6485AC'),
    veil: 0.6,
    day: 1,
    open: 0,
  },
  {
    // Inside the clouds the sun grows weaker.
    at: 0.34,
    sunlight: lamp('#FAF3EE', 1.05),
    shadeHigh: lamp('#AAC6EA', 0.36),
    shadeLow: lamp('#84A1CB', 0.18),
    haze: lightFor('#7D98B7'),
    below: lightFor('#1B2946'),
    belowClouds: lightFor('#4E6382'),
    dusk: lightFor('#4F719C'),
    veil: 0.55,
    day: 0.75,
    open: 0,
  },
  {
    // Below them: the blue of dusk.
    at: 0.45,
    sunlight: lamp('#D3E0F6', 0.62),
    shadeHigh: lamp('#8FB0E0', 0.25),
    shadeLow: lamp('#6A8ABF', 0.11),
    haze: lightFor('#4A648E'),
    below: lightFor('#121C33'),
    belowClouds: lightFor('#2D4061'),
    dusk: lightFor('#34507D'),
    veil: 0.45,
    day: 0.15,
    open: 0,
  },
  {
    at: 0.55,
    sunlight: lamp('#A9C1EE', 0.27),
    shadeHigh: lamp('#6E90CB', 0.13),
    shadeLow: lamp('#4E6DA8', 0.055),
    haze: lightFor('#263B63'),
    below: lightFor('#0B1223'),
    belowClouds: lightFor('#18243E'),
    dusk: lightFor('#1E3156'),
    veil: 0.3,
    day: 0,
    open: 0,
  },
  {
    // Indigo, with the first stars.
    at: 0.65,
    sunlight: lamp('#8C9EDC', 0.09),
    shadeHigh: lamp('#5C6CB0', 0.05),
    shadeLow: lamp('#424F8A', 0.022),
    haze: lightFor('#11192F'),
    below: lightFor('#070B16'),
    belowClouds: lightFor('#0C1222'),
    dusk: lightFor('#0F172B'),
    veil: 0.1,
    day: 0,
    open: 0.45,
  },
  {
    at: 0.75,
    sunlight: lamp('#7E8CD0', 0.03),
    shadeHigh: lamp('#4A5AA6', 0.017),
    shadeLow: lamp('#34437F', 0.008),
    haze: lightFor('#080B15'),
    below: lightFor('#05070E'),
    belowClouds: lightFor('#070A13'),
    dusk: lightFor('#070A14'),
    veil: 0,
    day: 0,
    open: 1,
  },
  {
    at: 0.84,
    sunlight: lamp('#7E8CD0', 0.01),
    shadeHigh: lamp('#4A5AA6', 0.005),
    shadeLow: lamp('#34437F', 0.0025),
    haze: lightFor('#05060B'),
    below: lightFor('#05060B'),
    belowClouds: lightFor('#05060B'),
    dusk: lightFor('#05060B'),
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
