// The light of the scene: the moon, the night sky, and what they do to the clouds on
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

// The night sky: how many degrees above the horizon, and which color it has there.
// The air is thicker further down, so that the moonlight shows more in it.
export const skyAwayFromMoon = [
  [0, '#2B3A50'], [0.7, '#28374D'], [1.5, '#25344A'], [3, '#203046'], [5, '#1C2B41'],
  [8, '#17263C'], [12, '#132136'], [18, '#0F1B2F'], [26, '#0C1728'], [37, '#0A1322'], [90, '#070D18'],
];
export const skyNearMoon = [
  [0, '#3D4E66'], [0.7, '#3A4B63'], [1.5, '#364860'], [3, '#30425B'], [5, '#2A3C56'],
  [8, '#23354F'], [12, '#1C2D47'], [18, '#16253C'], [26, '#111E33'], [37, '#0E192B'], [90, '#09111E'],
];

// How the light changes on the way down, from the moonlit night to the darkness of space.
//   sunlight              what the side of a cloud that faces the moon gets
//   shadeHigh, shadeLow   what the shaded side gets from the sky, on top and in the folds
//   haze                  the air in front of clouds further away
//   below, belowClouds    what shows through the gaps, straight down, and the clouds deep down in it
//   dusk                  the light along the horizon once the sky with the moon is out of reach
//   glow                  the light of the air around the moon
//   veil                  how thick the haze in the gaps is
//   day                   1 while the sky with the moon is in reach, 0 when it is gone
//   open                  0 while the sky hides the depth of space, 1 when nothing does
const stages = [
  {
    // Above the clouds and between their tops.
    at: 0,
    sunlight: lamp('#E6EEF9', 0.34),
    shadeHigh: lamp('#A9C0E4', 0.085),
    shadeLow: lamp('#7F9CC8', 0.034),
    haze: lightFor('#28374E'),
    below: lightFor('#080E19'),
    belowClouds: lightFor('#54657F'),
    dusk: lightFor('#1C2A3E'),
    glow: lamp('#C3D2EA', 0.25),
    veil: 0.5,
    day: 1,
    open: 0,
  },
  {
    at: 0.22,
    sunlight: lamp('#E6EEF9', 0.33),
    shadeHigh: lamp('#A9C0E4', 0.09),
    shadeLow: lamp('#7F9CC8', 0.036),
    haze: lightFor('#25344B'),
    below: lightFor('#080D18'),
    belowClouds: lightFor('#506179'),
    dusk: lightFor('#1B283C'),
    glow: lamp('#C3D2EA', 0.25),
    veil: 0.5,
    day: 1,
    open: 0,
  },
  {
    // Inside the clouds the eye gets used to the dark, so that the weaker light still shows their shapes.
    at: 0.34,
    sunlight: lamp('#DEE8F7', 0.32),
    shadeHigh: lamp('#9FB8DE', 0.10),
    shadeLow: lamp('#7593C0', 0.040),
    haze: lightFor('#22304A'),
    below: lightFor('#070C16'),
    belowClouds: lightFor('#44546C'),
    dusk: lightFor('#1A2740'),
    glow: lamp('#C3D2EA', 0.22),
    veil: 0.45,
    day: 0.75,
    open: 0,
  },
  {
    // Below them only a little of the moonlight is left.
    at: 0.45,
    sunlight: lamp('#CFDDF3', 0.26),
    shadeHigh: lamp('#8FAAD6', 0.090),
    shadeLow: lamp('#6A88B6', 0.036),
    haze: lightFor('#1C2A43'),
    below: lightFor('#060B14'),
    belowClouds: lightFor('#36455C'),
    dusk: lightFor('#182439'),
    glow: lamp('#C3D2EA', 0.06),
    veil: 0.35,
    day: 0.15,
    open: 0,
  },
  {
    at: 0.55,
    sunlight: lamp('#B7C9EA', 0.15),
    shadeHigh: lamp('#7590BF', 0.055),
    shadeLow: lamp('#54709F', 0.022),
    haze: lightFor('#142033'),
    below: lightFor('#050911'),
    belowClouds: lightFor('#28364B'),
    dusk: lightFor('#111B2C'),
    glow: lamp('#C3D2EA', 0.001),
    veil: 0.25,
    day: 0,
    open: 0,
  },
  {
    // Nearly black, with the first stars between the last clouds.
    at: 0.65,
    sunlight: lamp('#9DB0DA', 0.06),
    shadeHigh: lamp('#6079AA', 0.024),
    shadeLow: lamp('#46608E', 0.010),
    haze: lightFor('#0C131F'),
    below: lightFor('#04070C'),
    belowClouds: lightFor('#18212F'),
    dusk: lightFor('#0A111C'),
    glow: lamp('#C3D2EA', 0.001),
    veil: 0.1,
    day: 0,
    open: 0.5,
  },
  {
    at: 0.75,
    sunlight: lamp('#8696C6', 0.02),
    shadeHigh: lamp('#4C6296', 0.007),
    shadeLow: lamp('#364C7A', 0.003),
    haze: lightFor('#06090F'),
    below: lightFor('#04060A'),
    belowClouds: lightFor('#0B101A'),
    dusk: lightFor('#06080E'),
    glow: lamp('#C3D2EA', 0.001),
    veil: 0,
    day: 0,
    open: 1,
  },
  {
    at: 0.84,
    sunlight: lamp('#8696C6', 0.006),
    shadeHigh: lamp('#4C6296', 0.002),
    shadeLow: lamp('#364C7A', 0.001),
    haze: lightFor('#05060B'),
    below: lightFor('#05060B'),
    belowClouds: lightFor('#05060B'),
    dusk: lightFor('#05060B'),
    glow: lamp('#C3D2EA', 0.001),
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
