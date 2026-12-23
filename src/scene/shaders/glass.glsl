// The panel of frosted glass behind the letters, like a good glass door: even, milky and smooth. What is behind
// it only shows as soft light, and its edges are polished. `behind` is the light that comes from behind it, `spot`
// the place on the screen from -1 to 1. Lengths count in letter heights.
uniform vec2 glassAt;            // from the middle of the title to the middle of the panel
uniform vec2 glassHalf;          // half its width and half its height
uniform mat3 glassBack;          // turns a direction in the world back into a place on the screen
uniform sampler2D glassSoft;     // what is behind it, blurred
uniform sampler2D glassSofter;   // and blurred a lot more
uniform float glassMilk;         // how milky it is: 1 is normal, 0 would be only blurred

const float GLASS_GAP = 0.045;   // from the back of the letters to the glass
const float GLASS_THICK = 0.08;
const float GLASS_ROUND = 0.03;  // the corners
const float GLASS_EDGE = 0.030;  // how wide the polished edge looks from the front
const vec3 GLASS_LETS = vec3(0.53, 0.57, 0.58);     // how much light comes through
const vec3 GLASS_MILKY = vec3(0.049, 0.0525, 0.058); // how much of the light of the letters it shows everywhere
const vec3 GLASS_GREEN = vec3(0.46, 0.76, 0.68);    // the color in the depth of its edges

// How far a spot is outside the panel, or inside if it is negative.
float glassOutline(vec2 p) {
  vec2 q = abs(p) - glassHalf + GLASS_ROUND;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - GLASS_ROUND;
}

// The light that comes through its satin face from this direction.
vec3 throughGlass(vec3 ray) {
  vec3 at = glassBack * ray;
  vec2 place = at.xy / max(at.z, 0.1) / lens * 0.5 + 0.5;
  vec4 soft = soften(glassSoft, place, vec2(textureSize(glassSoft, 0)));
  vec4 softer = soften(glassSofter, place, vec2(textureSize(glassSofter, 0)));
  vec3 light = mix(soft.rgb / soft.a, softer.rgb / softer.a, 0.6) * GLASS_LETS;
  return light / (1.0 + 1.6 * light.g);   // even the moon only makes it glow softly, so that the letters stay clear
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

  // What makes it milky: its satin face spreads the light of the letters all over the panel, most of it close to them.
  vec3 through = throughGlass(ray);
  float around = textureLod(titleLight, (p + glassAt) / titleLightSize + 0.5, 0.0).r;
  vec3 milk = titleGlow * GLASS_MILKY * (1.0 + 2.0 * around) + signLight(p + glassAt) * 0.055;
  vec3 light = through + milk * glassMilk;
  // Close to its edges some of that light gets lost in the glass.
  light *= 1.0 - vec3(0.32, 0.24, 0.26) * exp(min(front, 0.0) / 0.16);

  // The polished edge: green, as in every thick glass, with a bright line where it catches the moon or the sky.
  vec2 q = abs(p) - glassHalf;
  float aside = smoothstep(-0.5, 0.5, (q.x - q.y) / GLASS_ROUND);
  vec2 outward = normalize(vec2(aside, 1.0 - aside) * sign(p) + 0.0001);
  float toMoon = max(dot(outward, normalize(sun.xy)), 0.0);
  float edge = clamp(0.5 + (front + GLASS_EDGE) / pixel, 0.0, 1.0);
  float line = clamp(0.5 + (front + max(GLASS_EDGE * 0.35, pixel)) / pixel, 0.0, 1.0);
  vec3 deep = light * GLASS_GREEN * 0.85 + sunlight * GLASS_GREEN * (0.03 + 0.10 * toMoon);
  vec3 shine = deep + sunlight * vec3(0.80, 1.0, 0.95) * (0.05 + 0.10 * max(outward.y, 0.0) + 0.7 * toMoon * toMoon);
  light = mix(light, mix(deep, shine, line), edge);
  // Its side, which shows when one looks up at it from below.
  light = mix(light, through * GLASS_GREEN * 0.6, clamp(0.5 + front / pixel, 0.0, 1.0));

  return mix(behind, light, shown);
}
