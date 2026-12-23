// The site's name in solid letters of frosted white acrylic with a dim light inside, and
// the small line that glows in the glass under it. The picture from letters.js says exactly
// how far every spot is from an edge, so the edges are smooth at every size.
uniform sampler2D letters;       // red = any ink, green = how far inside a solid letter, in letter heights. Outside is negative
uniform sampler2D titleLight;    // red = their light in the air around them, green = on the glass behind them
uniform vec2 titleLightSize;     // of that picture, in letter heights
uniform vec3 titleAt;            // the middle of their front
uniform vec2 titleSize;          // of the picture of the letters, in letter heights
uniform float titleLetter;       // the height of one letter in the world
uniform float titleShown;
uniform vec3 titleGlow;          // color and strength of their light
uniform vec3 sunlight;           // the light of the scene, the same as for the clouds
uniform vec3 shadeHigh;
uniform vec3 shadeLow;

const float DEEP = 0.10;            // how thick the letters are, in letter heights
const float PRINT = DEEP + 0.045;   // how far behind their front the glass is, which carries the small line
const float MIST = 0.16;            // how much of their light hangs in the air

vec2 letterAt(vec2 p) {
  return textureLod(letters, p / titleSize + 0.5, 0.0).rg;
}

// The light of the letters on the panel of glass, as a white surface would show it there.
vec3 signLight(vec2 p) {
  return titleGlow * 1.3 * textureLod(titleLight, p / titleLightSize + 0.5, 0.0).g;
}

vec2 outwardAt(vec2 p) {
  const float reach = 0.012;
  vec2 outward = vec2(
    letterAt(p - vec2(reach, 0.0)).g - letterAt(p + vec2(reach, 0.0)).g,
    letterAt(p - vec2(0.0, reach)).g - letterAt(p + vec2(0.0, reach)).g);
  return outward / max(length(outward), 0.0001);
}

// Puts something bright over something dark. Counted like the eye sees it, so that the edge stays smooth.
vec3 cover(vec3 below, vec3 above, float share) {
  below = max(below, 0.0);
  vec3 low = (1.0 - share) / (0.3 + below), high = share / (0.3 + above);
  return (below * low + above * high) / (low + high);
}

vec3 withLetters(vec3 behind, vec2 p, vec2 slope, vec2 stepX, vec2 stepY) {
  float pixel = max(length(stepX), length(stepY));
  if (abs(p.x) * 2.0 > titleSize.x || abs(p.y) * 2.0 > titleSize.y) return behind;

  float inside = letterAt(p).g;
  if (inside < -length(slope) * DEEP - pixel) {
    vec2 at = p + slope * PRINT;
    if (letterAt(at).r == 0.0 || letterAt(at).g > -0.2) return behind;
    float ink = 0.0;
    for (int i = 0; i < 4; i++) ink += 0.25 * letterAt(at + (float(i & 1) - 0.5) * 0.5 * stepX + (float(i >> 1) - 0.5) * 0.5 * stepY).r;
    return cover(behind, titleGlow * 0.62, ink);
  }

  // The front shines evenly, only a little less towards the edges: the light sits in the middle of the strokes.
  vec3 front = titleGlow * mix(0.80, 1.04, smoothstep(0.0, 0.075, inside));
  if (inside > pixel) return front;

  // The sides: where the ray meets a letter on its way back.
  const int STEPS = 8;
  float most = inside, before = inside, met = inside > 0.0 ? 0.0 : -1.0;
  for (int i = 1; i <= STEPS; i++) {
    float deep = DEEP * float(i) / float(STEPS);
    float here = letterAt(p + slope * deep).g;
    if (met < 0.0 && here > 0.0) met = deep - DEEP / float(STEPS) * here / (here - before);
    if (here > most) most = here;
    before = here;
  }
  if (met < 0.0) met = DEEP;
  float solid = clamp(most / pixel + 0.5, 0.0, 1.0);
  if (solid > 0.0) {
    vec2 at = p + slope * met;
    vec2 outward = outwardAt(at);
    float glass = textureLod(titleLight, (at + outward * 0.05) / titleLightSize + 0.5, 0.0).g;
    // Some light comes through the acrylic, some back from the bright glass. The moon adds very little.
    vec3 side = titleGlow * (0.13 + 0.10 * exp(-met / 0.02) + 0.28 * glass * met / DEEP);
    side += 0.8 * (sunlight * max(dot(outward, sun.xy), 0.0) + mix(shadeLow, shadeHigh, outward.y * 0.5 + 0.5));
    behind = cover(behind, side, solid);
  }
  return cover(behind, front, clamp(inside / pixel + 0.5, 0.0, 1.0));
}

vec3 withTitle(vec3 behind, vec2 spot) {
  vec3 ray = look * vec3(spot * lens, 1.0);
  float away = eye.z - titleAt.z;
  vec2 slope = ray.xy / max(-ray.z, 0.05);       // how far the ray moves sideways on its way back through a letter
  vec2 p = (eye.xy - titleAt.xy + slope * away) / titleLetter;
  vec2 stepX = dFdx(p), stepY = dFdy(p);
  if (away < 0.1 || ray.z > -0.05) return behind;
  vec3 light = mix(behind, withLetters(behind, p, slope, stepX, stepY), titleShown);
  // Their light hangs in the cold air around them.
  vec2 at = p / titleLightSize + 0.5;
  if (any(greaterThan(abs(at - 0.5), vec2(0.5)))) return light;
  return light + titleGlow * MIST * textureLod(titleLight, at, 0.0).r * titleShown;
}
