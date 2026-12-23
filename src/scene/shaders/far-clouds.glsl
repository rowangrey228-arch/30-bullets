// Paints the clouds that are too far away to fly through: small ones deep down in the gaps, and very
// thin ones high up in the sky. Both are flat pictures seen from straight above, and repeat without a seam.
//   first turn    red = how high the deep clouds reach, green = the high clouds, blue = streaks in the haze
//   second turn   red = how much the deep clouds hide, green = how much light is on them, blue and alpha = green and blue from before
precision highp float;
precision highp int;

in vec2 uv;
out vec4 color;

uniform sampler2D heights;   // what the first turn has painted
uniform int turn;

const float DEEP_TILE = 17.0;   // the same as in sky.glsl
const float RISE = 1.5;         // how high the deep clouds are
const vec3 LIGHT = vec3(0.50, 0.36, -0.79);   // about where the moon stands

// Two random numbers from 0 to 1 for every cell.
vec2 dice(ivec2 cell, int seed) {
  uvec3 v = uvec3(ivec3(cell, seed)) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x;
  return vec2(v.xy >> 8u) / 16777215.0;
}

// Smooth hills and valleys from about -1 to 1. `cells` = how many there are from edge to edge.
float hills(vec2 p, ivec2 cells, int seed) {
  p *= vec2(cells);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float value = 0.0;
  for (int n = 0; n < 4; n++) {
    ivec2 corner = ivec2(n & 1, n >> 1);
    float turned = dice((i + corner + cells * 8) % cells, seed).x * 6.2832;
    vec2 weight = mix(1.0 - u, u, vec2(corner));
    value += weight.x * weight.y * dot(vec2(cos(turned), sin(turned)), f - vec2(corner));
  }
  return value * 1.5;
}

float waves(vec2 p, ivec2 cells, int seed, int count, float weaker) {
  float sum = 0.0, size = 1.0, all = 0.0;
  for (int i = 0; i < 7; i++) {
    if (i >= count) break;
    sum += size * hills(p, cells, seed + i);
    all += size;
    size *= weaker;
    cells *= 2;
  }
  return sum / all;
}

// Round heads of different sizes pressed together. 0 to 1.
float heads(vec2 p, int cells, int seed) {
  p *= float(cells);
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  float highest = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 near = ivec2(x, y);
    vec2 head = dice((i + near + cells * 8) % cells, seed);
    vec2 away = vec2(near) + head - f;
    float size = 0.45 + 0.55 * fract(head.x * 7.3 + head.y * 3.1);
    highest = max(highest, size - dot(away, away) / size);
  }
  return highest;
}

float deepClouds(vec2 p) {
  p += 0.016 * vec2(waves(p, ivec2(9), 40, 3, 0.55), waves(p, ivec2(9), 50, 3, 0.55));
  float cover = 0.62 * hills(p, ivec2(3), 1) + 0.55 * hills(p, ivec2(7), 2) + 0.34 * hills(p, ivec2(15), 3);
  float heaps = 0.46 * heads(p, 13, 4) + 0.30 * heads(p, 29, 5) + 0.16 * heads(p, 61, 6) + 0.10 * heads(p, 127, 7);
  return cover * 1.05 + (heaps - 0.52) * 1.25 - 0.10 + 0.05 * waves(p, ivec2(150), 8, 2, 0.6);
}

float highClouds(vec2 p) {
  float bend = waves(p, ivec2(4), 60, 3, 0.5);
  vec2 q = p + vec2(0.0, bend * 0.11);
  float patches = smoothstep(-0.10, 0.42, waves(p, ivec2(2, 3), 70, 3, 0.55));
  float threads = waves(q, ivec2(3, 27), 80, 5, 0.66);
  float fine = waves(q, ivec2(11, 90), 90, 3, 0.62);
  return patches * smoothstep(-0.34, 0.62, threads + 0.35 * fine);
}

void main() {
  if (turn == 0) {
    color = vec4(deepClouds(uv), highClouds(uv), 0.5 + 0.5 * waves(uv, ivec2(2, 9), 100, 5, 0.55), 1.0);
    return;
  }
  vec4 here = textureLod(heights, uv, 0.0);
  float hides = 1.0 - exp(-max(here.r + 0.02, 0.0) * 7.0);
  // Light comes from low above the far horizon: it catches the edges on that side, shines through
  // the thin parts, and what is higher on its way throws a long soft shade.
  vec2 way = LIGHT.xz / DEEP_TILE;
  float shade = 0.0, thick = 0.0;
  for (int i = 0; i < 20; i++) {
    float far = 0.05 * pow(1.22, float(i));
    float there = textureLod(heights, uv + way * far, 0.0).r;
    shade = max(shade, ((there - here.r) * RISE - LIGHT.y * far) / (0.10 + 0.25 * far));
    if (i < 7) thick += max(there, 0.0);
  }
  float lit = (1.0 - clamp(shade, 0.0, 1.0)) * exp(-thick * 0.35);
  color = vec4(hides, 0.10 + 0.90 * lit, here.g, here.b);
}
