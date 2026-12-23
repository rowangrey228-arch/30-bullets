// Works out one cell of the block of light for each pixel:
//   red    sunlight that the clouds around it pass on
//   green  skylight that arrives there, directly or passed on
//   blue   how much of the sun gets through to it
//   alpha  how much cloud is in it
// All of them from 0 to about 1.
precision highp float;
precision highp int;
precision highp sampler3D;

out vec4 cell;

#include sky
#include shape

uniform sampler3D lit;      // the block as it is now
uniform vec4 block;         // how it lies in space, see blockFor in cloud-light.js
uniform float first;        // the first slice to work out
uniform int task;           // 0 = first guess, 1 = pass the light on once more, 2 = everything, for clouds that have drifted

const float THICKNESS = 9.0;
const float SOFT = 0.28;    // cloud scatters light mostly forward, so this share of its thickness really stops it
const float KEPT = 0.985;   // how much of the light is left after each time it is passed on
const float GROUND = 0.30;  // light from below, compared with the sky
const float NEARNESS = 3.0;

vec3 inBlock(vec3 p) {
  float away = max(block.x - p.z, 0.0);
  return vec3(0.5 + 0.5 * p.x / (block.y * away + block.z), (p.y - FLOOR) / (ROOF - FLOOR), log(1.0 + away / NEARNESS) * block.w);
}

vec3 fromBlock(vec3 at) {
  float away = (exp(at.z / block.w) - 1.0) * NEARNESS;
  return vec3((at.x * 2.0 - 1.0) * (block.y * away + block.z), mix(FLOOR, ROOF, at.y), block.x - away);
}

float blurFor(float size) {
  return max(0.0, log2(size * float(textureSize(shapes, 0).x) / TILE));
}

// How much cloud a straight way out of the block goes through, in short steps first and then longer ones.
float cloudAlong(vec3 p, vec3 way, float size, int detail) {
  float walked = 0.0, sum = 0.0;
  for (int i = 0; i < 18; i++) {
    vec3 q = p + way * (walked + size * 0.5);
    if (q.y > ROOF || sum * THICKNESS * SOFT > 9.0) break;
    sum += cloudAt(q, blurFor(size), detail) * size;
    walked += size;
    size *= 1.22;
  }
  return sum * THICKNESS;
}

vec4 lookUp(vec3 p) {
  return textureLod(lit, inBlock(p), 0.0);
}

void main() {
  ivec3 size = CELLS;
  ivec2 pixel = ivec2(gl_FragCoord.xy);
  ivec3 at = ivec3(pixel.x, pixel.y % size.y, int(first) + pixel.y / size.y);
  vec3 p = fromBlock((vec3(at) + 0.5) / vec3(size));
  vec3 beside = fromBlock((vec3(at) + 1.5) / vec3(size));
  float wide = (abs(beside.x - p.x) + abs(beside.y - p.y) + abs(beside.z - p.z)) / 3.0;

  // Nobody asks for the light in clear air far from any cloud.
  if (clearAround(p) > 0.6 + 2.0 * wide) {
    cell = vec4(0.4, 1.0, task == 1 ? texelFetch(lit, at, 0).b : exp(-SOFT * cloudAlong(p, sun, wide, 0)), 0.0);
    return;
  }
  if (task == 1) cell = texelFetch(lit, at, 0);
  else {
    float through = exp(-SOFT * cloudAlong(p, sun, wide * 0.6, 1));
    float dense = cloudAt(p, blurFor(wide), 1);
    cell = vec4(0.0, 0.0, through, dense);
    if (task == 0) {
      float above = exp(-0.12 * cloudAlong(p, vec3(0.0, 1.0, 0.0), wide, 0));
      cell.rg = vec2(0.75 * pow(through, 0.7), above);
      return;
    }
  }

  // The light that arrives from all around: from the clouds in every direction, and from the sky behind them.
  vec2 around = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    vec3 way = vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)) * 1.1547 - 0.57735;
    float open = 1.0, walked = 0.0, step_ = max(0.22, wide * 0.8);
    for (int k = 0; k < 4; k++) {
      vec4 there = lookUp(p + way * (walked + step_ * 0.5));
      float stops = 1.0 - exp(-there.a * THICKNESS * SOFT * step_);
      around += open * stops * (there.rg * KEPT + vec2(there.b * 0.25, 0.0));
      open *= 1.0 - stops;
      walked += step_;
      step_ *= 2.0;
    }
    around.g += open * (way.y > 0.0 ? 1.0 : GROUND);
  }
  cell.rg = around / 8.0;
}
