// Paints the clouds that are too far away to fly through, seen from straight above:
//   red     how much the large soft shapes deep down hide
//   green   how much light is on them
//   blue    the very thin clouds high up in the sky
// The picture repeats without a seam.
precision highp float;
precision highp int;

in vec2 uv;
out vec4 color;

const vec2 TO_MOON = vec2(0.53, -0.85);   // about where the moon stands, seen from above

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

float deepShapes(vec2 p) {
  p += 0.035 * vec2(waves(p, ivec2(5), 40, 3, 0.5), waves(p, ivec2(5), 50, 3, 0.5));
  return waves(p, ivec2(4), 1, 5, 0.46);
}

// Soft patches with torn, slightly combed edges.
float highClouds(vec2 p) {
  p += 0.045 * vec2(waves(p, ivec2(4), 60, 4, 0.55), waves(p, ivec2(4), 65, 4, 0.55));
  float patches = waves(p, ivec2(3, 4), 70, 6, 0.58) + 0.30 * hills(p, ivec2(2), 79);
  float threads = waves(p + vec2(0.0, p.x), ivec2(9, 31), 80, 4, 0.62);
  float thick = smoothstep(-0.18, 0.72, patches + 0.22 * threads);
  return thick * (1.0 - 0.35 * thick);
}

void main() {
  float here = deepShapes(uv);
  // What rises towards the moon gets more of its light than what falls away from it.
  float rises = here - deepShapes(uv + TO_MOON * 0.012);
  color = vec4(smoothstep(-0.12, 0.42, here), clamp(0.5 + 5.0 * rises, 0.0, 1.0), highClouds(uv), 1.0);
}
