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
const float GLASS_THICK = 0.06;
const float GLASS_ROUND = 0.04;  // the corners
const float GLASS_BEVEL = 0.008; // the polished edge
const vec3 SMOKE = vec3(0.56, 0.52, 0.42);       // how much light the glass lets through. Less of the blue makes it smoky
const vec3 ICE = vec3(0.91, 0.98, 1.02);         // the white of the fog, a little cold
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
  return seen.rgb / seen.a;
}

// A drop is a small lens: it shows what is behind it upside down. `lean` is which way its surface leans.
vec3 glassDrop(vec2 lean, vec3 ray, vec3 between, float sunHere) {
  float steep = dot(lean, lean);
  if (steep > 0.94) { lean *= sqrt(0.94 / steep); steep = 0.94; }
  vec3 normal = vec3(lean, sqrt(1.0 - steep));
  vec2 bent = refract(ray, normal, 0.75).xy * 1.333;     // into the water, and out of its flat back
  vec3 light = glassSees(glassClear, vec3(bent, -sqrt(max(1.0 - dot(bent, bent), 0.04)))) * SMOKE * 1.35;
  light *= 1.0 - 0.72 * smoothstep(0.45, 0.88, steep);    // the rim lets little light through
  float focus = max(-dot(lean, normalize(sun.xy)), 0.0);  // the sun gathers on the far side
  float glint = pow(max(dot(normal, between), 0.0), 160.0);
  return light + sunlight * sunHere * (0.30 * focus * focus + 3.0 * glint);
}

vec3 withGlass(vec3 behind, vec2 spot) {
  vec3 ray = look * vec3(spot * lens, 1.0);
  float away = (eye.z - titleAt.z) / titleLetter + DEEP + GLASS_GAP;
  float pixel = away * lens.y * dFdy(spot.y);
  vec2 slant = ray.xy / -ray.z;
  vec2 p = (eye.xy - titleAt.xy) / titleLetter + slant * away - glassAt;

  // Its front, and all of its depth behind it.
  float front = glassOutline(p), whole = front;
  for (int i = 1; i < 4; i++) whole = min(whole, glassOutline(p + slant * GLASS_THICK * float(i) / 3.0));
  float shown = clamp(0.5 - whole / pixel, 0.0, 1.0) * titleShown;
  if (shown <= 0.0) return behind;

  vec2 at = p / (glassHalf * 2.0) + 0.5;
  float level = log2(max(pixel * glassFine, 1.0));
  vec4 water = textureLod(glassWater, at, level);
  vec2 lit = textureLod(glassShade, at, 0.0).rg;
  float fog = water.a;

  // The sky and the clouds behind it: clear where the fog is wiped away, more and more blurred where it is thicker.
  vec3 light = mix(glassSees(glassClear, ray), glassSees(glassFrost, ray), smoothstep(0.0, 0.25, fog));
  light = mix(light, glassSees(glassMilk, ray), smoothstep(0.2, 0.9, fog));
  light *= SMOKE * (1.0 - 0.5 * fog);
  // The fog itself: white in the sun, and lit by the sky and the bright clouds below where the letters shade it.
  vec3 toEye = normalize(-ray);
  vec3 between = normalize(toEye + sun);
  float tilt = dot(between.xy, between.xy) / (between.z * between.z);
  float sheen = exp(-tilt / 0.11), gloss = exp(-tilt / 0.03);
  vec3 around = mix(shadeLow, shadeHigh, 0.7) * 0.6 + sunlight * 0.10;
  vec3 milk = sunlight * lit.r * (sun.z * (0.02 + 0.22 * fog) + sheen * (0.03 + 0.12 * fog));
  milk += around * lit.g * (0.10 + 0.38 * fog);
  // Every tiny drop in it is bright on top, where it shows the clouds from below, and on the side of the sun.
  vec2 mist = (water.rg * 2.0 - 1.0) * (1.0 - water.b);
  light += milk * ICE * (1.0 + 0.5 * dot(mist, vec2(0.35, 0.94))) + sunlight * lit.r * 0.09 * gloss;

  // The drops, looked at in four places of every pixel.
  vec3 drops = vec3(0.0);
  float wet = 0.0;
  vec3 straight = normalize(ray);
  for (int i = 0; i < 4; i++) {
    vec2 shift = vec2(float(i) - 1.5, float((i * 2 + 1) % 5) - 2.0) * 0.25 * pixel;
    vec4 drop = textureLod(glassWater, at + shift / (glassHalf * 2.0), max(level - 1.0, 0.0));
    if (drop.b < 0.02) continue;
    drops += glassDrop((drop.rg * 2.0 - 1.0) / drop.b, straight, between, lit.r) * drop.b;
    wet += drop.b;
  }
  light = light * (1.0 - wet * 0.25) + drops * 0.25;

  // The edges. Through the front one sees the sides of the panel from within. They work like mirrors, green and dim.
  float inner = clamp(0.5 + glassOutline(p + slant * GLASS_THICK * 0.66) / pixel, 0.0, 1.0);
  float under = clamp(0.5 + front / pixel, 0.0, 1.0);
  float bevel = clamp(1.0 + (front + GLASS_BEVEL) / pixel, 0.0, 1.0);
  if (max(inner, bevel) > 0.0) {
    vec2 q = abs(p) - glassHalf;
    float aside = smoothstep(-0.5, 0.5, (q.x - q.y) / GLASS_ROUND);
    float facing = dot(normalize(vec2(aside, 1.0 - aside)) * sign(p), normalize(sun.xy));
    vec3 side = mix(glassSees(glassMilk, ray * vec3(1.0, -1.0, 1.0)), glassSees(glassMilk, ray * vec3(-1.0, 1.0, 1.0)), aside);
    light = mix(light, side * GREEN * 0.55, inner);
    // The side one sees from outside is the one below.
    light = mix(light, glassSees(glassMilk, ray) * GREEN * 0.5, under);
    // The polished edge in front catches the sun on the right and at the top, here more and there less.
    float catches = max(facing, 0.0);
    vec3 shine = sunlight * catches * catches * (0.25 + 0.75 * fog + pow(catches, 40.0)) + glassSees(glassMilk, ray) * 0.45;
    light = mix(light, shine, bevel * (1.0 - under));
  }

  return mix(behind, light, shown);
}
