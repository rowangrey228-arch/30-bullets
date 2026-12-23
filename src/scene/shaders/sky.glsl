// The sunset behind the clouds. The clouds use it too, for the haze far away.
uniform sampler2D sky;
uniform vec3 sunGlow;
uniform vec3 below;
uniform vec3 belowClouds;
uniform sampler2D map;
uniform vec3 eye;
uniform vec2 drift;
uniform vec3 sun;
uniform float day;           // 1 at the start, 0 once the sunset is out of reach

vec3 sunset(vec3 ray) {
  float up = sqrt(clamp(ray.y, 0.0, 1.0));
  float nearSun = dot(normalize(ray.xz), normalize(sun.xz)) * 0.5 + 0.5;
  vec3 color = textureLod(sky, vec2(up, 0.25 + 0.5 * smoothstep(0.72, 1.0, nearSun)), 0.0).rgb;
  // Looking down through a gap: haze that gets deeper and bluer.
  if (ray.y < 0.0) {
    vec2 at = eye.xz + drift * 0.8 + ray.xz * min((eye.y + 7.0) / -ray.y, 60.0);
    float lower = textureLod(map, at / 19.0 + 0.4, 2.0 + log2(1.0 - 1.0 / ray.y) * 0.5).r;
    vec3 deep = mix(below, belowClouds, smoothstep(0.35, 0.85, lower));
    color = mix(color, deep, smoothstep(0.0, -0.20, ray.y));
  }
  float near = max(dot(ray, sun), 0.0);
  float glow = 0.16 * pow(near, 60.0) + 0.55 * pow(near, 420.0) + 1.1 * pow(near, 2600.0);
  color += sunGlow * glow * smoothstep(-0.25, 0.02, ray.y);
  return mix(below, color, day);
}
