// One layer of the 3D block that holds the big shapes of the clouds, from below to above:
// red = how deep inside a cloud (negative: how far outside), green = how much it
// billows (1) or frays (0), blue = how thick it is.
in vec2 uv;
out vec4 color;
uniform float slice;
uniform sampler2D map;

const float SEA = 24.0;       // the pattern repeats after this distance
const float ROOF = 4.6;       // nothing is higher than this
const float FLOOR = -4.2;     // and nothing lower than this
const float BETWEEN = -0.85;  // above this height lies the sea of clouds, below it a broken second layer

bool second;

// How high the heaps reach at a place, and in y how much they billow.
vec2 topAt(vec2 at) {
  vec4 m = textureLod(map, second ? at.yx / SEA + 0.37 : at / SEA, 0.0);
  if (second) return vec2(mix(-3.2, -2.0 + m.r * 0.9, smoothstep(0.42, 0.62, m.g)), 0.6);
  float heap = m.r * m.r * (3.0 - 2.0 * m.r);
  return vec2(mix(-0.8, 0.15 + heap * mix(0.9, 2.1, m.b), smoothstep(0.30, 0.50, m.g)), mix(0.4, 1.0, m.b));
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
    vec3 dice = random3(ivec3(wrap(ivec3(here, 0), cells).xy, cells + (second ? 7 : 0)));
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
  second = p.y < BETWEEN;
  vec4 m = textureLod(map, p.xz / SEA, 0.0);
  float bottom = second ? -2.75 + 0.3 * m.a : -0.35 - 0.3 * m.a;
  vec2 top = topAt(p.xz);
  const float near = 0.12;
  vec2 slope = vec2(topAt(p.xz + vec2(near, 0.0)).x - topAt(p.xz - vec2(near, 0.0)).x,
                    topAt(p.xz + vec2(0.0, near)).x - topAt(p.xz - vec2(0.0, near)).x) / (2.0 * near);
  float depth = (top.x - p.y) / sqrt(1.0 + dot(slope, slope));
  depth = join(depth, lobes(p, 15, bottom), 0.14);
  depth = join(depth, lobes(p, 28, bottom), 0.09);
  depth = min(depth, p.y - bottom);
  float billows = second ? 0.55 : smoothstep(bottom, bottom + 0.8, p.y);
  float loose = pieces(p) - 0.12 * smoothstep(-0.4, 0.6, p.y) * 9.0;
  color = vec4(max(depth, loose), mix(0.15, billows, smoothstep(-0.05, 0.05, depth - loose)), 1.0, 1.0);
}
