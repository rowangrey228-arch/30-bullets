// The sky behind the clouds. The clouds use it too, for the haze far away, and the title for its reflections.
uniform sampler2D sky;        // its colors, from the horizon up, away from the sun and towards it
uniform vec3 below;
uniform vec3 belowClouds;
uniform sampler2D map;
uniform vec3 eye;
uniform vec2 drift;
uniform vec3 sun;
uniform float day;           // 1 at the start, 0 once the day is out of reach

vec3 skyAt(vec3 ray) {
  float up = sqrt(clamp(ray.y, 0.0, 1.0));
  float nearSun = dot(normalize(ray.xz), normalize(sun.xz)) * 0.5 + 0.5;
  vec3 color = textureLod(sky, vec2(up, 0.25 + 0.5 * nearSun), 0.0).rgb;
  // Looking down through a gap: haze that gets deeper and bluer.
  if (ray.y < 0.0) {
    vec2 at = eye.xz + drift * 0.8 + ray.xz * min((eye.y + 7.0) / -ray.y, 60.0);
    float lower = textureLod(map, at / 19.0 + 0.4, 2.0 + log2(1.0 - 1.0 / ray.y) * 0.5).r;
    vec3 deep = mix(below, belowClouds, smoothstep(0.35, 0.85, lower));
    color = mix(color, deep, smoothstep(0.0, -0.20, ray.y));
  }
  return mix(below, color, day);
}
