// The site's name in solid letters of frosted white acrylic with a dim light inside, and
// the small line that glows in the glass under it. The picture from letters.js says exactly
// how far every spot is from an edge, so the edges are smooth at every size.
uniform sampler2D letters;       // red = any ink, green = how far inside a solid letter, in letter heights. Outside is negative
uniform sampler2D titleLight;    // red = their light in the air around them, green = how brightly each part of them glows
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

vec2 letterAt(vec2 p) {
  return textureLod(letters, p / titleSize + 0.5, 0.0).rg;
}

vec2 lightAt(vec2 p) {
  return textureLod(titleLight, p / titleLightSize + 0.5, 0.0).rg;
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

  // The front glows softly from within. A fine rim along its edge is darker, as in every real sign.
  vec3 front = titleGlow * (0.25 + 0.75 * lightAt(p).g) * (1.0 - 0.70 * exp(-max(inside, 0.0) / 0.009));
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
    // Some of the light comes out here too, most of it close to the front. The moon adds very little.
    vec3 side = titleGlow * (0.18 + 0.12 * exp(-met / 0.03)) * (0.4 + 0.9 * lightAt(at - outward * 0.04).g);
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
  // Their light in the air: a fine seam right at the edge, and very little further out, because the air is so clear up here.
  if (any(greaterThan(abs(p) * 2.0, titleLightSize))) return light;
  float far = any(greaterThan(abs(p) * 2.0, titleSize)) ? 1.0 : max(-letterAt(p).g, 0.0);
  float air = 0.055 * exp(-far / 0.012) + 0.030 * exp(-far / 0.055) + 0.028 * lightAt(p).r;
  return light + titleGlow * air * titleShown;
}
