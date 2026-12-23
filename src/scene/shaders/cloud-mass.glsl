// One layer of the 3D block that holds the big shapes of the clouds, from below to above:
// red = how deep inside a cloud (negative: how far outside), green = how much it
// billows (1) or frays (0), blue = how thick the clouds are here, alpha = soft swells.
in vec2 uv;
out vec4 color;
uniform float slice;
uniform sampler2D map;

const float BETWEEN = -1.15;  // above: the sea of clouds. Below: the thinner layer under it

bool below;

// How high the heaps reach at a place, and in y how much they billow.
vec2 topAt(vec2 sea) {
  if (below) {
    vec4 m = textureLod(map, sea.yx / SEA + 0.37, 0.0);
    return vec2(mix(-3.9, -2.7 + m.r * 1.2, smoothstep(0.36, 0.58, m.g)), 0.6);
  }
  vec4 m = textureLod(map, sea / SEA, 0.0);
  float heap = m.r * m.r * (3.0 - 2.0 * m.r);
  float top = 0.15 + heap * mix(0.9, 2.1, m.b) + smoothstep(0.75, 1.0, m.b) * smoothstep(0.35, 0.8, m.r) * 0.6;
  return vec2(mix(-0.9, top, smoothstep(0.30, 0.50, m.g)), mix(0.45, 1.0, m.b));
}

float join(float a, float b, float soft) {
  float h = max(soft - abs(a - b), 0.0) / soft;
  return max(a, b) + h * h * soft * 0.25;
}

// Round lobes that sit on the heaps, on their tops and on their sides.
float lobes(vec3 p, int cells, float bottom) {
  float wide = SEA / float(cells);
  ivec2 cell = ivec2(floor(p.xz / wide));
  float most = -9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 here = cell + ivec2(x, y);
    vec3 dice = random3(ivec3(wrap(ivec3(here, 0), cells).xy, cells + (below ? 7 : 0)));
    vec2 middle = (vec2(here) + dice.xy) * wide;
    vec2 top = topAt(middle);
    float r = wide * mix(0.30, 0.72, fract(dice.z * 7.7)) * smoothstep(bottom - 0.1, bottom + 0.5, top.x);
    if (r < 0.02) continue;
    float squash = mix(0.5, 1.0, top.y);
    vec3 off = p - vec3(middle.x, top.x - r * squash * mix(-0.25, 1.1, dice.z), middle.y);
    off.y /= squash;
    most = max(most, (r - length(off)) * squash);
  }
  return most;
}

// Single torn pieces between the layers.
float pieces(vec3 p) {
  const int cells = 14;
  float wide = SEA / float(cells);
  ivec3 cell = ivec3(floor(p / wide));
  float most = -9.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 here = cell + ivec3(x, y, z);
    vec3 dice = random3(wrap(here, cells) + 71);
    float chance = fract(dice.x * 13.7 + dice.y * 5.1);
    if (chance > 0.42) continue;
    vec3 off = p - (vec3(here) + dice) * wide;
    float r = wide * mix(0.12, 0.42, chance / 0.42);
    off.y *= 1.6;
    off.x *= 0.75;
    most = max(most, (r - length(off)) * 0.62);
  }
  return most;
}

void main() {
  vec3 p = vec3(uv.x * SEA, mix(FLOOR, ROOF, slice), uv.y * SEA);
  below = p.y < BETWEEN;
  vec4 m = textureLod(map, p.xz / SEA, 0.0);
  float bottom = below ? -3.5 + 0.3 * m.a : -0.2 - 0.35 * m.a + 0.2 * m.r;
  vec2 top = topAt(p.xz);
  const float near = 0.12;
  vec2 slope = vec2(topAt(p.xz + vec2(near, 0.0)).x - topAt(p.xz - vec2(near, 0.0)).x,
                    topAt(p.xz + vec2(0.0, near)).x - topAt(p.xz - vec2(0.0, near)).x) / (2.0 * near);
  float depth = (top.x - p.y) / sqrt(1.0 + dot(slope, slope));
  depth = join(depth, lobes(p, 15, bottom), 0.14);
  depth = join(depth, lobes(p, 28, bottom), 0.09);
  depth = min(depth, p.y - bottom);
  float height = clamp((p.y - bottom) / max(top.x - bottom, 0.3), 0.0, 1.0);
  float billows = smoothstep(0.05, 0.55, height) * top.y;

  float loose = pieces(p) - smoothstep(-0.2, 0.8, p.y);
  billows = mix(0.1, billows, smoothstep(-0.05, 0.05, depth - loose));
  depth = max(depth, loose);

  float swells = 0.5 + 0.5 * hills(vec3(uv, 0.0) + vec3(0.0, 0.0, p.y / SEA), 7);
  color = vec4(depth, billows, 1.0, swells);
}
