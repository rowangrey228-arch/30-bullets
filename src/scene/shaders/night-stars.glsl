// The small stars of the night above the clouds: sharp, still points, placed by chance. They belong to the sky and
// not to the screen, so they stay in their places when the camera moves. Those below the clouds are in stars.js.

// Three numbers by chance, from 0 to 1, for one square of the sky.
vec3 chances(vec2 square) {
  vec3 p = fract(square.xyx * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yzz) * p.zyx);
}

// Cuts the sky into squares. Some of them hold one star, somewhere in the square.
vec3 starsIn(vec2 at, float size, float often, float seed, float fine) {
  vec2 square = floor(at / size);
  vec3 place = chances(square + seed), looks = chances(square + seed + 57.0);
  if (place.z > often) return vec3(0.0);
  vec2 away = (fract(at / size) - 0.1 - 0.8 * place.xy) * size / fine;
  // For every star there are four that shine half as bright. Some are a little yellow, some a little blue.
  return min(inversesqrt(looks.x), 25.0) * exp(-0.5 * dot(away, away)) * mix(vec3(1.12, 0.97, 0.80), vec3(0.80, 0.93, 1.18), looks.y);
}

vec3 nightStars(vec3 ray) {
  vec2 at = ray.xy / max(-ray.z, 0.05);
  float pixel = 0.5 * (length(dFdx(at)) + length(dFdy(at)));
  if (ray.y <= 0.0 || ray.z > -0.05 || day <= 0.0) return vec3(0.0);
  // Next to the bright moon the eye sees only few of them, and the haze above the horizon hides the rest.
  float clear = smoothstep(1.8, 9.0, fromMoon(ray) / moonRadius);
  clear *= sqrt(clear) * exp(-0.045 / ray.y) * day;
  // A star is always a point of about two pixels. On a sharp display it is smaller, and just as much stronger.
  float fine = max(0.7 * pixel, 0.0008);
  vec3 light = starsIn(at, 0.05, 0.5, 7.0, fine) + starsIn(at, 0.057, 0.55, 38.0, fine) + starsIn(at, 0.065, 0.62, 69.0, fine);
  if (light.r <= 0.0) return light;
  return light * clear * 0.034 * 1.0e-6 / (fine * fine) * exp(-3.0 * thinClouds(ray));
}
