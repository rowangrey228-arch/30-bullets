// The night sky, and the darkness deep down, in one direction. The clouds use it too, for the haze far away,
// and the glass for what it reflects. The moon itself is not in it, only the shine of the air around it.
uniform sampler2D sky;          // its colors, from the horizon up, away from the moon and towards it
uniform sampler2D farClouds;    // clouds that are too far away to fly through, see far-clouds.glsl
uniform vec3 glow;              // the light of the air around the moon
uniform vec3 dusk;              // what is left of the sky when the moon is gone
uniform vec3 below;             // the darkness deep down in the gaps
uniform vec3 belowClouds;       // the soft shapes in it
uniform vec3 eye;
uniform vec2 drift;
uniform vec3 sun;               // where the light comes from: the moon
uniform vec4 moonPlace;         // the direction to its middle, and its radius at distance 1
uniform float day;              // 1 at the start, 0 when the moon is gone

const float DEEPEST = -9.0;     // how low the soft shapes far below lie. The camera never gets there.
const float AGAIN = 17.0;       // their picture repeats after this distance

// How far a direction is from the middle of the moon, counted in its radii.
float fromMoon(vec3 ray) {
  if (ray.z > -0.05) return 50.0;
  return distance(ray.xy / -ray.z, moonPlace.xy / -moonPlace.z) / moonPlace.w;
}

// The very thin clouds high up: 0 is clear sky. Flat patches, which the low view draws out into bands.
float thinClouds(vec3 ray) {
  if (ray.y < 0.01) return 0.0;
  vec2 at = ray.xz / ray.y + drift * 0.12;
  float blur = log2(max(0.105 / (ray.y * sqrt(ray.y)), 1.0));
  float thick = textureLod(farClouds, at / 14.0 + vec2(0.60, 0.01), blur).b;
  float torn = textureLod(farClouds, vec2(at.y, -at.x) / 4.3 + vec2(0.15, 0.37), blur + 1.7).b;
  return thick * (0.45 + 1.4 * torn) * exp(-0.06 / ray.y);
}

vec3 nightSky(vec3 ray) {
  float up = sqrt(clamp(ray.y, 0.0, 1.0));
  float near = max(dot(normalize(ray.xz), normalize(moonPlace.xz)), 0.0);
  vec3 color = textureLod(sky, vec2(up, 0.25 + 0.5 * near * near), 0.0).rgb;
  // Around the moon the air shines, steeply less with the distance, as measured in photos.
  // The rest of the shine is made in the lens, see moonGlare in moon.glsl.
  float off = max(fromMoon(ray), 1.0);
  color += glow * 0.11 / (off * off);
  // Thin clouds shine when the moon is behind them.
  color += glow * thinClouds(ray) * (0.02 + 0.34 / (1.0 + off * off * 0.22));
  return color;
}

vec3 skyAt(vec3 ray) {
  vec3 color = dusk;
  if (day > 0.0) color = mix(dusk, nightSky(ray), day);
  if (ray.y >= 0.0) return color;
  // Looking down into the gaps: darkness with a few large soft shapes in it, and less air in the way the steeper it goes.
  float down = max(-ray.y, 0.02), away = (eye.y - DEEPEST) / down;
  vec2 at = eye.xz + drift * 0.6 + ray.xz * away;
  vec2 shape = textureLod(farClouds, at / AGAIN, log2(max(away * 0.086 / sqrt(down), 1.0))).rg;
  return mix(color, mix(below, belowClouds * shape.g, shape.r), exp(-0.10 / down));
}

// How much of space shows in this direction, from 0 to 1. The darkness opens in large soft patches.
float openAt(vec3 ray, float open) {
  float dark = textureLod(farClouds, ray.xy * 0.4 + 0.15, 2.0).r;
  return smoothstep(0.0, 1.0, open * 2.0 - dark);
}
