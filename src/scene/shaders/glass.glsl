// The panel of icy glass behind the letters. `behind` is the light that comes from
// behind it, `spot` the place on the screen from -1 to 1. Lengths count in letter heights.
uniform vec2 glassAt;            // from the middle of the title to the middle of the panel
uniform vec2 glassHalf;          // half its width and half its height
uniform mat3 glassBack;          // turns a direction in the world back into a place on the screen
uniform sampler2D glassClear;    // what is behind it
uniform sampler2D glassFrost;    // the same, blurred
uniform sampler2D glassMilk;     // and blurred a lot
uniform sampler2D glassWater;    // red and green = which way ice and water lean, blue = water, alpha = ice and fog
uniform sampler2D glassGlow;     // the light of the letters: blue = how strong, red and green = from which side
uniform vec3 glassLight;         // the color and strength of that light
uniform float glassFine;         // pixels of the ice in one letter height
uniform float glassGrain;        // about one pixel of the page, in letter heights

const float GLASS_GAP = 0.045;   // from the back of the letters to the glass
const float GLASS_THICK = 0.08;
const float GLASS_ROUND = 0.04;  // the corners
const float GLASS_BEVEL = 0.008; // the polished edge
const vec3 SMOKE = vec3(0.56, 0.56, 0.54);       // how much light the glass lets through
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

// A drop is a small lens: it shows what is behind it upside down. `lean` is which way its surface leans,
// `glow` the light of the letters.
vec3 glassDrop(vec2 lean, vec3 ray, vec3 glow) {
  float steep = dot(lean, lean);
  if (steep > 0.94) { lean *= sqrt(0.94 / steep); steep = 0.94; }
  vec3 normal = vec3(lean, sqrt(1.0 - steep));
  vec2 bent = refract(ray, normal, 0.75).xy * 1.333;     // into the water, and out of its flat back
  vec3 onward = vec3(bent, -sqrt(max(1.0 - dot(bent, bent), 0.04)));
  vec3 light = glassSees(glassClear, onward) * SMOKE * 1.35;
  light *= 1.0 - 0.72 * smoothstep(0.45, 0.88, steep);    // the rim lets little light through
  light += sunlight * 6.0 * pow(max(dot(onward, sun), 0.0), 300.0);
  // The letters show as a bright spot on the side where they are, and their light gathers on the other side.
  vec3 between = normalize(normalize(vec3(glow.xy, 0.25 * glow.z + 0.0001)) - ray);
  float spot = pow(max(dot(normal, between), 0.0), 40.0), focus = max(-dot(lean, glow.xy), 0.0) / (glow.z + 0.001);
  // Frozen, it is a little cloudy inside.
  return light + glassLight * glow.z * (0.16 + 0.9 * focus * focus + 2.6 * spot);
}

// Facets of ice, each tilted its own way. Only the few that lie just right for the light flash up.
float glassSparks(vec2 p, vec2 wanted) {
  vec2 place = p / (glassGrain * 1.7), cell = floor(place);
  vec4 luck = fract(sin(vec4(dot(cell, vec2(127.1, 311.7)), dot(cell, vec2(269.5, 183.3)), dot(cell, vec2(113.5, 271.9)), dot(cell, vec2(246.1, 124.6)))) * 43758.5453);
  vec2 off = place - cell - 0.5 - (luck.xy - 0.5) * 0.4;
  vec2 miss = (luck.zw - 0.5) * 2.4 - wanted;
  return exp(-dot(miss, miss) * 110.0) * smoothstep(0.5, 0.1, length(off));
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
  vec3 glow = textureLod(glassGlow, at, 0.0).rgb;
  float ice = water.a;
  vec2 lean = (water.rg * 2.0 - 1.0) * (1.0 - water.b);
  vec3 straight = normalize(ray);

  // What is behind it, the more blurred and the darker, the thicker the ice. Only where water ran is it clear.
  vec3 light = mix(glassSees(glassClear, ray), glassSees(glassFrost, ray), smoothstep(0.04, 0.14, ice));
  light = mix(light, glassSees(glassMilk, ray), smoothstep(0.12, 0.55, ice));
  float steep = min(dot(lean, lean), 1.0);
  light *= SMOKE * exp(-1.5 * ice) * (1.0 - 0.6 * steep);
  // Moonlight from behind makes the ice shine, most of all where one looks towards the moon.
  float toMoon = max(dot(straight, sun), 0.0);
  float through = 0.16 + 0.45 * pow(toMoon, 5.0) + 0.9 * pow(toMoon, 40.0);
  light += sunlight * ice * ice * through * (1.0 + 1.5 * steep) * (1.0 + 0.5 * dot(lean, normalize(sun.xy)));
  // The clouds below throw a little of it back up to its front.
  light += (mix(shadeLow, shadeHigh, 0.5) + sunlight * 0.16) * ice;
  // The light of the letters from the front. It comes in so flat that every edge of the ice shows.
  float lit = max(glow.z + 1.9 * dot(lean, glow.xy), 0.0);
  light += glassLight * lit * ice * (0.45 + 2.2 * ice);
  // Sparks.
  vec2 toLetters = normalize(vec3(glow.xy, 0.4 * glow.z + 0.0001)).xy, toEye = -straight.xy;
  light += glassLight * glow.z * ice * 7.0 * glassSparks(p, (toLetters + toEye) * 0.55);
  light += sunlight * ice * 8.0 * through * glassSparks(p + 3.7, (slant - sun.xy / -sun.z) * 0.8);

  // The drops, looked at in four places of every pixel.
  vec3 drops = vec3(0.0);
  float wet = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 shift = vec2(float(i) - 1.5, float((i * 2 + 1) % 5) - 2.0) * 0.25 * pixel;
    vec4 drop = textureLod(glassWater, at + shift / (glassHalf * 2.0), max(level - 1.0, 0.0));
    if (drop.b < 0.02) continue;
    drops += glassDrop((drop.rg * 2.0 - 1.0) / drop.b, straight, glow) * drop.b;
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
    light = mix(light, side * GREEN * 0.55 + glassLight * glow.z * 0.16 + sunlight * max(facing, 0.0) * 0.5, inner);
    // The side one sees from outside is the one below.
    light = mix(light, glassSees(glassMilk, ray) * GREEN * 0.5, under);
    // The polished edge in front catches the moon on the right and at the top, here more and there less.
    float catches = max(facing, 0.0);
    vec3 shine = sunlight * catches * catches * (0.5 + 1.5 * ice + 2.0 * pow(catches, 40.0)) + glassLight * glow.z * 0.6 + glassSees(glassMilk, ray) * 0.45;
    light = mix(light, shine, bevel * (1.0 - under));
  }

  return mix(behind, light, shown);
}
