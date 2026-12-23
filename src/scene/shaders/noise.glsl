// Random but repeatable patterns that tile without a seam.
precision highp float;
precision highp int;

// Three random numbers from 0 to 1 for every cell.
vec3 random3(ivec3 cell) {
  uvec3 v = uvec3(cell) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}

// Numbers cells round and round. `%` is only safe for numbers that aren't negative.
ivec3 wrap(ivec3 cell, int cells) {
  return (cell + cells * 8) % cells;
}

// Smooth hills and valleys, roughly -1 to 1.
float hills(vec3 p, int cells) {
  p *= float(cells);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float value = 0.0;
  for (int n = 0; n < 8; n++) {
    ivec3 corner = ivec3(n & 1, (n >> 1) & 1, (n >> 2) & 1);
    vec3 slope = random3(wrap(i + corner, cells) + cells * 57) * 2.0 - 1.0;
    vec3 weight = mix(1.0 - u, u, vec3(corner));
    value += weight.x * weight.y * weight.z * dot(slope, f - vec3(corner));
  }
  return value * 1.6;
}

// Round heads of very different sizes pressed together, like cauliflower. 0 to 1.
float heads(vec3 p, int cells) {
  p *= float(cells);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float highest = 0.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    ivec3 near = ivec3(x, y, z);
    vec3 head = random3(wrap(i + near, cells) + cells * 131);
    vec3 away = vec3(near) + head - f;
    float size = 0.5 + 0.5 * fract(head.x * 7.3 + head.y * 3.1);
    highest = max(highest, size - dot(away, away) / size);
  }
  return highest;
}

// Round domes of different sizes pressed together, like cauliflower. 0 to 1.
float domes(vec3 p, int cells) {
  p *= float(cells);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float highest = 0.0;
  for (int z = -1; z <= 1; z++)
  for (int y = -1; y <= 1; y++)
  for (int x = -1; x <= 1; x++) {
    ivec3 near = ivec3(x, y, z);
    vec3 dome = random3(wrap(i + near, cells) + cells * 131);
    vec3 away = vec3(near) + dome - f;
    float size = 0.72 + 0.28 * fract(dome.x * 7.3 + dome.y * 3.1);
    highest = max(highest, size - dot(away, away));
  }
  return highest;
}
