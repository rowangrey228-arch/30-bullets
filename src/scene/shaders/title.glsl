// The site's name as solid white letters that hang in the sky, and the small line
// printed on the glass under it. The picture from letters.js says exactly how far
// every spot is from an edge, so the edges are smooth at every size.
uniform sampler2D letters;     // red = any ink, green = how far inside a solid letter, in letter heights. Outside is negative
uniform vec3 titleAt;          // the middle of their front
uniform vec2 titleSize;        // of the whole picture, in letter heights
uniform float titleLetter;     // the height of one letter in the world
uniform float titleShown;
uniform vec3 sunlight;         // the light of the scene, the same as for the clouds
uniform vec3 shadeHigh;
uniform vec3 shadeLow;

const float DEEP = 0.10;       // how thick the letters are, in letter heights
const float ROUND = 0.009;     // how far their edges are rounded off
const float PRINT = DEEP + 0.045;   // how far behind their front the glass is, which carries the small line
const float FROM_CLOUDS = 0.25;   // how much sunlight the clouds below throw back up
const vec3 PAINT = vec3(1.27, 1.31, 1.29);   // clean white: as bright as the clouds in the sun

vec2 letterAt(vec2 p) {
  return textureLod(letters, p / titleSize + 0.5, 0.0).rg;
}

vec2 outwardAt(vec2 p) {
  const float reach = 0.012;
  vec2 outward = vec2(
    letterAt(p - vec2(reach, 0.0)).g - letterAt(p + vec2(reach, 0.0)).g,
    letterAt(p - vec2(0.0, reach)).g - letterAt(p + vec2(0.0, reach)).g);
  return outward / max(length(outward), 0.0001);
}

// White satin paint in the light of the scene: the sun, the blue sky above and the bright clouds below.
// `lit` says whether the sun gets there, `open` how much of the rest.
vec3 painted(vec3 normal, vec3 ray, float lit, float open) {
  float facing = max(dot(normal, sun), 0.0) * lit;
  vec3 around = mix(shadeLow + sunlight * FROM_CLOUDS, shadeHigh, normal.y * 0.5 + 0.5);
  float gleam = max(dot(normal, normalize(sun - ray)), 0.0);
  gleam = 0.06 / pow(1.0 - 0.94 * gleam * gleam, 2.0);
  return PAINT * (sunlight * facing + around * open) + sunlight * lit * 0.0032 * gleam;
}

vec3 withTitle(vec3 behind, vec2 spot) {
  vec3 ray = normalize(look * vec3(spot * lens, 1.0));
  vec2 slope = ray.xy / -ray.z;       // how far the ray moves sideways on its way back through a letter
  vec2 p = (eye.xy - titleAt.xy + slope * (eye.z - titleAt.z)) / titleLetter;
  vec2 stepX = dFdx(p), stepY = dFdy(p);
  if (abs(p.x) * 2.0 > titleSize.x || abs(p.y) * 2.0 > titleSize.y) return behind;

  float inside = letterAt(p).g;
  float pixel = max(length(stepX), length(stepY));
  vec3 flatNormal = vec3(0.0, 0.0, 1.0);
  if (inside < -length(slope) * DEEP - pixel) {
    vec2 at = p + slope * PRINT;
    if (letterAt(at).r == 0.0 || letterAt(at).g > -0.2) return behind;
    float ink = 0.0;
    for (int i = 0; i < 4; i++) ink += 0.25 * letterAt(at + (float(i & 1) - 0.5) * 0.5 * stepX + (float(i >> 1) - 0.5) * 0.5 * stepY).r;
    return mix(behind, painted(flatNormal, ray, 1.0, 1.0), ink * titleShown);
  }

  // The flat front needs nothing else.
  if (inside > ROUND + pixel) {
    vec3 sky = skyAt(vec3(ray.xy, -ray.z)) * 0.04;
    return mix(behind, painted(flatNormal, ray, 1.0, 1.0) + sky, titleShown);
  }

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
  vec3 side = vec3(0.0);
  if (solid > 0.0) {
    vec2 at = p + slope * met;
    vec2 outward = outwardAt(at);
    // Other letters stand in the way of the sun, and close ones also of the rest of the light.
    vec2 toSun = sun.xy / sun.z * met;
    float blocked = -1.0;
    for (int i = 1; i <= 4; i++) blocked = max(blocked, letterAt(at + outward * 0.012 + toSun * float(i) * 0.25).g);
    float lit = 1.0 - smoothstep(-0.008, 0.008, blocked);
    float open = 0.55 + 0.45 * clamp(-letterAt(at + outward * 0.16).g / 0.16, 0.0, 1.0);
    open *= mix(1.0, 0.72, met / DEEP);
    side = painted(vec3(outward, 0.0), ray, lit, open);
  }

  // The front with its finely rounded edge, which is about as broad as a pixel: four parts of the pixel.
  vec2 outward = outwardAt(p);
  vec4 front = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    float at = inside + (float(i) - 1.5) * 0.25 * pixel;
    float covers = clamp(at / (pixel * 0.25) + 0.5, 0.0, 1.0);
    float tilt = clamp(1.0 - at / ROUND, 0.0, 1.0);
    front += vec4(painted(vec3(outward * tilt, sqrt(1.0 - tilt * tilt)), ray, 1.0, 1.0), 1.0) * covers * 0.25;
  }
  front.rgb += skyAt(vec3(ray.xy, -ray.z)) * 0.04 * front.a;

  solid = max(solid, front.a);
  return mix(behind, behind * (1.0 - solid) + side * (solid - front.a) + front.rgb, titleShown);
}
