// The sky and the air around the clouds, in one direction. The clouds use it too, for the haze far away,
// and the title and the glass for what they reflect.
uniform sampler2D sky;          // the colors of the day, from the horizon up, away from the sun and towards it
uniform sampler2D highClouds;   // very thin clouds far above: how much of the sky they hide
uniform sampler2D map;
uniform vec3 dusk;              // the light along the horizon once the day is out of reach
uniform vec3 below;             // straight down, between the clouds
uniform vec3 belowClouds;       // the clouds down there
uniform vec3 eye;
uniform vec2 drift;
uniform vec3 sun;
uniform float day;              // 1 at the start, 0 once the day is out of reach

vec3 daySky(vec3 ray) {
  float up = sqrt(clamp(ray.y, 0.0, 1.0));
  float nearSun = dot(normalize(ray.xz), normalize(sun.xz)) * 0.5 + 0.5;
  vec3 color = textureLod(sky, vec2(up, 0.25 + 0.5 * nearSun), 0.0).rgb;
  if (ray.y > 0.0 && ray.z < 0.0) {
    vec2 at = ray.xy / -ray.z / vec2(1.62, 0.86);
    color = mix(color, vec3(0.95, 0.96, 0.97), 0.30 * textureLod(highClouds, vec2(at.x * 0.5 + 0.5, sqrt(at.y)), 0.0).r);
  }
  return color;
}

// Deep down lies a second layer of clouds, broken, smaller and dimmer than those around the camera.
vec3 deepDown(vec3 ray) {
  float away = (eye.y + 9.0) / max(-ray.y, 0.02);
  vec2 at = eye.xz + drift * 0.6 + ray.xz * away;
  float blur = max(log2(away * 0.055), 0.0);
  float thick = textureLod(map, at / 15.0 + 0.4, blur).r * 0.66 + textureLod(map, at.yx / 4.7, blur + 1.7).r * 0.34;
  float towardsSun = textureLod(map, (at + normalize(sun.xz) * 0.5) / 15.0 + 0.4, blur).r;
  float lit = clamp(0.45 + (thick - towardsSun) * 2.2, 0.0, 1.0);
  return mix(below, belowClouds * mix(0.5, 1.25, lit), smoothstep(0.60, 0.80, thick));
}

vec3 skyAt(vec3 ray) {
  vec3 color = dusk;
  if (day > 0.0) color = mix(dusk, daySky(ray), day);
  // Looking down, the air gets darker and bluer.
  if (ray.y < 0.0) color = mix(deepDown(ray), color, exp(ray.y * mix(3.5, 9.0, day)));
  return color;
}
