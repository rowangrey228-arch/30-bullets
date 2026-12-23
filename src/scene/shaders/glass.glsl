// The panel of frosted glass behind the letters. `behind` is the light that comes
// from behind it, `spot` the place on the screen from -1 to 1. Lengths count in letter heights.
uniform vec2 glassAt;            // from the middle of the title to the middle of the panel
uniform vec2 glassHalf;          // half its width and half its height
uniform mat3 glassBack;          // turns a direction in the world back into a place on the screen
uniform sampler2D glassClear;    // what is behind it
uniform sampler2D glassFrost;    // the same, blurred
uniform sampler2D glassMilk;     // and blurred a lot
uniform sampler2D glassWater;    // red and green = the slope of the water on it, alpha = the fog
uniform sampler2D glassShade;    // red = how much sun gets past the letters, green = how much light from the sky
uniform float glassFine;         // pixels of that water in one letter height

const float GLASS_GAP = 0.045;   // from the back of the letters to the glass
const float GLASS_THICK = 0.075;
const float GLASS_ROUND = 0.10;  // the corners
const float GLASS_BEVEL = 0.011; // the polished edge
const vec3 SMOKE = vec3(0.36, 0.40, 0.44);       // how much light the glass lets through
const vec3 GREEN = vec3(0.40, 0.62, 0.60);       // the color in the depth of its edges

// How far a spot is outside the panel, or inside if it is negative.
float glassOutline(vec2 p) {
  vec2 q = abs(p) - glassHalf + GLASS_ROUND;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - GLASS_ROUND;
}

// What a picture of the scene shows in this direction.
vec3 glassSees(sampler2D picture, vec3 ray) {
  vec3 at = glassBack * ray;
  vec4 seen = textureLod(picture, at.xy / max(at.z, 0.1) / lens * 0.5 + 0.5, 0.0);
  return seen.rgb / max(seen.a, 0.02);
}

vec3 withGlass(vec3 behind, vec2 spot) {
  vec3 ray = look * vec3(spot * lens, 1.0);
  float away = (eye.z - titleAt.z) / titleLetter + DEEP + GLASS_GAP;
  float pixel = away * lens.y * dFdy(spot.y);
  vec2 slant = ray.xy / -ray.z;
  vec2 p = (eye.xy - titleAt.xy) / titleLetter + slant * away - glassAt;

  float front = glassOutline(p), back = glassOutline(p + slant * GLASS_THICK);
  float shown = clamp(0.5 - min(front, back) / pixel, 0.0, 1.0) * titleShown;
  if (shown <= 0.0) return behind;

  vec2 at = p / (glassHalf * 2.0) + 0.5;
  vec4 water = textureLod(glassWater, at, log2(max(pixel * glassFine, 1.0)));
  vec2 lit = textureLod(glassShade, at, 0.0).rg;
  float fog = water.a;

  // Through the frosted front: the sky and the clouds, blurred, more so where the fog is thick.
  vec3 light = mix(glassSees(glassFrost, ray), glassSees(glassMilk, ray), smoothstep(0.1, 0.8, fog));
  light *= SMOKE * (1.0 - 0.25 * fog);
  // The fog itself, white in the sun.
  vec3 toEye = normalize(-ray);
  vec3 between = normalize(toEye + sun);
  float tilt = dot(between.xy, between.xy) / (between.z * between.z);
  float sheen = exp(-tilt / 0.11);
  light += sunlight * lit.r * (sun.z * (0.02 + 0.15 * fog) + sheen * (0.03 + 0.06 * fog));
  light += mix(shadeLow, shadeHigh, 0.7) * lit.g * (0.10 + 0.24 * fog);

  // The edges. Through the front one sees the sides of the panel from within, green and clear.
  vec2 q = abs(p) - glassHalf + GLASS_ROUND;
  vec2 outward = sign(p) * (min(q.x, q.y) > 0.0 ? normalize(q) : q.x > q.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));
  float facing = dot(outward, normalize(sun.xy));
  float inner = clamp(0.5 + glassOutline(p + slant * GLASS_THICK * 0.66) / pixel, 0.0, 1.0);
  vec3 side = glassSees(glassFrost, vec3(ray.xy - 2.0 * outward * max(dot(ray.xy, outward), 0.0), ray.z)) * GREEN * 0.62;
  side += sunlight * 0.10 * max(facing, 0.0);
  light = mix(light, side, inner);
  // The side one sees from outside, mostly the one below.
  float under = clamp(0.5 + front / pixel, 0.0, 1.0);
  light = mix(light, glassSees(glassMilk, ray) * GREEN * 0.45, under);
  // The polished edge in front catches the sun on the right and at the top.
  float bevel = (1.0 - under) * clamp(1.0 - (-front - GLASS_BEVEL) / pixel, 0.0, 1.0);
  float catches = max(facing, 0.0);
  vec3 shine = sunlight * (0.30 * catches * catches + 1.2 * pow(catches, 40.0)) + glassSees(glassMilk, ray) * (0.32 + 0.25 * facing);
  light = mix(light, shine, bevel * 0.85);

  return mix(behind, light, shown);
}
