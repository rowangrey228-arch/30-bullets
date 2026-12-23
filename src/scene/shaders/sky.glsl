// The night sky, and the air around the clouds, in one direction. The clouds use it too, for the haze far away,
// and the title and the glass for what they reflect. The moon itself is not in it, only the shine around it.
uniform sampler2D sky;          // its colors, from the horizon up, away from the moon and towards it
uniform sampler2D farClouds;    // clouds too far away to fly through, see far-clouds.glsl
uniform vec3 glow;              // the light of the air around the moon
uniform vec3 dusk;              // the light along the horizon once the sky with the moon is out of reach
uniform vec3 below;             // straight down, between the clouds
uniform vec3 belowClouds;       // the lit side of the clouds down there
uniform vec3 eye;
uniform vec2 drift;
uniform vec3 sun;               // where the light comes from: the moon
uniform float day;              // 1 at the start, 0 once the sky with the moon is out of reach

const float DEEPEST = -9.0;     // the height of the clouds far below. The camera never gets there.
const float AGAIN = 17.0;       // their picture repeats after this distance

// How far a direction is from the middle of the moon, measured on the picture like the moon itself.
float fromMoon(vec3 ray) {
  if (ray.z > -0.05) return 9.0;
  // The moon hangs a little lower than its light seems to come from, see moon-place.js.
  vec2 middle = sun.xy / -sun.z - vec2(0.0, 0.16);
  return length(ray.xy / -ray.z - middle);
}

// The very thin clouds high up: 0 is clear sky.
float thinClouds(vec3 ray) {
  if (ray.y < 0.015) return 0.0;
  vec2 at = ray.xz / ray.y + drift * 0.12;
  at = vec2(at.x * 0.913 - at.y * 0.408, at.x * 0.408 + at.y * 0.913);
  float blur = log2(max(0.105 / (ray.y * sqrt(ray.y)), 1.0));
  float thick = textureLod(farClouds, at / 14.0, blur).b;
  float torn = textureLod(farClouds, at.yx / 3.7 + 0.3, blur + 1.9).b;
  return thick * (0.55 + 1.1 * torn) * min(0.18 / ray.y + 0.45, 1.6) * exp(-0.05 / ray.y);
}

vec3 nightSky(vec3 ray) {
  float up = sqrt(clamp(ray.y, 0.0, 1.0));
  float near = dot(normalize(ray.xz), normalize(sun.xz)) * 0.5 + 0.5;
  vec3 color = textureLod(sky, vec2(up, 0.25 + 0.5 * near), 0.0).rgb;
  // The haze lies in thin uneven layers.
  float streaks = textureLod(farClouds, vec2(atan(ray.x, -ray.z) * 0.35, up * 1.3), 0.5).a - 0.5;
  color *= 1.0 + 0.45 * streaks * exp(-max(ray.y, 0.0) / 0.12);
  // Dust and ice in the air shine around the moon, far out and most in the thick air above the horizon.
  // What shines right beside it is in moon.glsl.
  float off = fromMoon(ray);
  float shine = 0.16 / (1.0 + off * off * 22.0) + 0.05 * exp(-off / 0.55);
  color += glow * shine * (0.45 + 0.55 * exp(-max(ray.y, 0.0) / 0.22));
  // Thin clouds shine when the moon is behind them.
  color += glow * thinClouds(ray) * (0.03 + 0.42 / (1.0 + off * off * 16.0));
  return color;
}

// The clouds far below, in a direction that looks down.
vec2 farBelow(vec3 ray) {
  float down = max(-ray.y, 0.02);
  float away = (eye.y - DEEPEST) / down;
  vec2 at = eye.xz + drift * 0.6 + ray.xz * away;
  return textureLod(farClouds, at / AGAIN, log2(max(away * 0.086 / sqrt(down), 1.0))).rg;
}

vec3 skyAt(vec3 ray) {
  vec3 color = dusk;
  if (day > 0.0) color = mix(dusk, nightSky(ray), day);
  if (ray.y >= 0.0) return color;
  // Looking down, there is less air in the way: the picture gets darker and clearer.
  vec2 cloud = farBelow(ray);
  vec3 deep = mix(below, belowClouds * cloud.g, cloud.r);
  return mix(color, deep, exp(-mix(0.16, 0.07, day) / -ray.y));
}

// How much of space shows in this direction, from 0 to 1. It begins between the last clouds.
float openAt(vec3 ray, float open) {
  if (open <= 0.0 || open >= 1.0 || ray.y >= 0.0) return open;
  return clamp(open * 2.0 - farBelow(ray).r, 0.0, 1.0);
}
