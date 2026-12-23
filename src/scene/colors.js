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
  [0, '#40576E'], [1.2, '#3E556C'], [2.8, '#3A5067'], [5.5, '#31465C'], [8.5, '#2A3F55'], [13.9, '#213244'],
  [19.2, '#1C2938'], [24.1, '#18232F'], [28.7, '#151D28'], [32.9, '#131922'], [36.7, '#11161D'], [90, '#0B0E13'],
];
export const skyNearMoon = [
  [0, '#4F667C'], [1.2, '#4C6379'], [2.8, '#465C73'], [5.5, '#3B5066'], [8.5, '#32475C'], [13.9, '#283849'],
  [19.2, '#212D3C'], [24.1, '#1C2733'], [28.7, '#19212C'], [32.9, '#161D27'], [36.7, '#141A22'], [90, '#0D1116'],
];

// How the light changes on the way down, from the moonlit night to the darkness of space.
//   sunlight              the moonlight that falls on the clouds
//   shadeHigh, shadeLow   what their dark sides get from the sky, on top and in the folds
//   haze                  the air in front of clouds further away
//   below, belowClouds    the darkness deep down in the gaps, and the soft shapes in it
//   dusk                  what is left of the sky when the moon is gone
//   glow                  the light of the air around the moon
//   veil                  how thick the darkness in the gaps is
//   day                   1 while the sky with the moon is there, 0 when both are gone
//   open                  0 while the sky hides the depth of space, 1 when nothing does
const stages = [
  {
    // Above the clouds and between their tops.
    at: 0,
    sunlight: lamp('#EAF2FD', 0.43),
    shadeHigh: lamp('#93B4E8', 0.31),
    shadeLow: lamp('#7F9CC8', 0.04),
    haze: lightFor('#111A26'),
    below: lightFor('#060A11'),
    belowClouds: lightFor('#1E2937'),
    dusk: lightFor('#141D29'),
    glow: lamp('#D3E3F5', 1.25),
    veil: 0.5,
    day: 1,
    open: 0,
  },
  {
    at: 0.22,
    sunlight: lamp('#EAF2FD', 0.43),
    shadeHigh: lamp('#93B4E8', 0.31),
    shadeLow: lamp('#7F9CC8', 0.04),
    haze: lightFor('#111A26'),
    below: lightFor('#060A11'),
    belowClouds: lightFor('#1C2735'),
    dusk: lightFor('#141D29'),
    glow: lamp('#D3E3F5', 1.25),
    veil: 0.5,
    day: 1,
    open: 0,
  },
  {
    // Between the walls of the clouds and in the mist.
    at: 0.38,
    sunlight: lamp('#E4EDFB', 0.30),
    shadeHigh: lamp('#8FB0E6', 0.24),
    shadeLow: lamp('#7D9AC8', 0.05),
    haze: lightFor('#101925'),
    below: lightFor('#060A11'),
    belowClouds: lightFor('#1A2432'),
    dusk: lightFor('#131C28'),
    glow: lamp('#D3E3F5', 1.25),
    veil: 0.4,
    day: 1,
    open: 0,
  },
  {
    // Under the clouds, with the moon behind their edge.
    at: 0.50,
    sunlight: lamp('#D8E4F8', 0.30),
    shadeHigh: lamp('#86A8E0', 0.26),
    shadeLow: lamp('#7693C4', 0.08),
    haze: lightFor('#0E1622'),
    below: lightFor('#05090F'),
    belowClouds: lightFor('#16202D'),
    dusk: lightFor('#111A26'),
    glow: lamp('#D3E3F5', 1.2),
    veil: 0.3,
    day: 0.8,
    open: 0,
  },
  {
    // The moon is gone, and the last clouds dissolve.
    at: 0.60,
    sunlight: lamp('#BCCDEE', 0.03),
    shadeHigh: lamp('#6E8DC6', 0.18),
    shadeLow: lamp('#5E7AAC', 0.06),
    haze: lightFor('#0A101A'),
    below: lightFor('#04070C'),
    belowClouds: lightFor('#0F1722'),
    dusk: lightFor('#0C131E'),
    glow: lamp('#D3E3F5', 0.6),
    veil: 0.15,
    day: 0,
    open: 0,
  },
  {
    // Space opens.
    at: 0.68,
    sunlight: lamp('#9DB0DA', 0.012),
    shadeHigh: lamp('#5A74A8', 0.07),
    shadeLow: lamp('#46608E', 0.02),
    haze: lightFor('#070B12'),
    below: lightFor('#04060A'),
    belowClouds: lightFor('#0A0F18'),
    dusk: lightFor('#080C14'),
    glow: lamp('#D3E3F5', 0.1),
    veil: 0.05,
    day: 0,
    open: 0.55,
  },
  {
    // From here on there is nothing but space.
    at: 0.75,
    sunlight: lamp('#8696C6', 0.004),
    shadeHigh: lamp('#4C6296', 0.02),
    shadeLow: lamp('#364C7A', 0.006),
    haze: lightFor('#05070C'),
    below: lightFor('#04060A'),
    belowClouds: lightFor('#070A10'),
    dusk: lightFor('#06080E'),
    glow: lamp('#D3E3F5', 0.01),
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
