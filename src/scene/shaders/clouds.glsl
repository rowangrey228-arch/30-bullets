// The light in the clouds. For every pixel a ray walks through the cloud layer
// and collects light on the way. Where the clouds are is said by cloud-shape.glsl,
// and how much light reaches each place was worked out ahead by cloud-light.glsl.
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 uv;
layout(location = 0) out vec4 light;     // color of the clouds, and how much of what is behind them shows
layout(location = 1) out vec4 front;     // the same, but only what floats in front of the title
layout(location = 2) out vec4 distance_; // how far away they are

#include sky
#include shape

uniform mat3 look;          // right, up and forward
uniform vec2 lens;
uniform vec2 pixels;
uniform vec2 nudge;         // moves the rays by less than a pixel, differently every frame
uniform vec2 finest;        // size of a finished pixel at distance 1, and what movement adds to it
uniform float turn;         // from 0 to 1, new in every frame, so the grain differs every frame
uniform int steps;          // how many steps a ray may take
uniform vec3 sunlight;
uniform vec3 shadeHigh;
uniform vec3 shadeLow;
uniform vec3 titleAt;       // where the title stands,
uniform vec2 titleSize;     // how large it is, counted in letters,
uniform float titleLetter;  // how high a letter is,
uniform vec3 titleGlow;     // and the light that the letters give off
uniform vec3 haze;
uniform float veil;         // how much blue haze lies in the gaps
uniform sampler3D lit;      // the light in the clouds, see cloud-light.glsl
uniform vec4 block;

const float THICKNESS = 26.0;  // how quickly a cloud hides what is behind it, for each unit of the way
const float SOFT = 2.5;        // the same for soft light, and how the block of light is spread: both as in cloud-light.glsl
const float NEARNESS = 3.0;
// Moonlight on its way through a cloud, scattered once, a few times and many times:
const vec3 STOPS = vec3(26.0, 9.0, 2.5);     // how quickly the cloud stops it,
const vec3 KEEPS = vec3(0.66, 0.74, 0.60);   // how much it keeps its direction (0 = not at all, 1 = fully),
const vec3 COUNTS = vec3(0.45, 0.16, 0.10);  // and how much of it there is
const float PASSED = 0.02;     // how much light the clouds pass on to each other
const float SKYLIGHT = 0.25;   // how much of the sky's light they catch,
const float LETTERS = 0.10;    // and how much of the letters' light
const float HAZE_REACH = 0.02;
const float FARTHEST = 70.0;
const float SHORTEST = 0.080;  // the first step of a ray
const float LONGER = 0.038;    // how much longer the steps get on the way
const float ON_THE_WAY = 0.85; // the part of its steps that a ray may use to get through the air. The rest is for clouds.
const float THIN = 0.10;       // anything thinner is mist, and has no edge that a ray would have to look for

vec3 inBlock(vec3 p) {
  float away = max(block.x - p.z, 0.0);
  return vec3(0.5 + 0.5 * p.x / (block.y * away + block.z), (p.y - FLOOR) / (ROOF - FLOOR), log(1.0 + away / NEARNESS) * block.w);
}

float grain(vec2 at) {
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))) + turn);
}

// How much cloud lies between a point and the moon, close to the point. The block knows the rest.
// Three looks are enough, because they move in every frame. If they stood still, every edge would throw three shadows.
float closeBy(vec3 p, float reach, float blur) {
  float j = fract(grain(gl_FragCoord.xy) * 5.0 + 0.3);
  return reach * (0.14 * cloudAt(p + sun * reach * 0.14 * j, blur, 2)
                + 0.30 * cloudAt(p + sun * reach * (0.14 + 0.30 * j), blur + 0.5, 2)
                + 0.56 * cloudAt(p + sun * reach * (0.44 + 0.56 * j), blur + 1.0, 1));
}

// How much of the moonlight a cloud sends on to the camera. It throws most of it forward,
// so the clouds near the moon are bright and those far away from it are dark.
vec3 towardsCamera(vec3 ray) {
  float off = acos(clamp(dot(ray, normalize(moonPlace.xyz)), -1.0, 1.0));
  vec3 k = 1.0 + KEEPS * KEEPS - 2.0 * KEEPS * cos(max(off - 0.6 * moonPlace.w, 0.0));
  return COUNTS * (1.0 - KEEPS * KEEPS) / (k * sqrt(k));
}

// Air in front of the clouds: bluish close by, the color of the horizon far away.
vec3 throughAir(vec3 color, float hidden, float reach, vec3 ray) {
  float faded = 1.0 - exp(-pow(reach * HAZE_REACH, 1.4));
  vec3 far = skyAt(normalize(vec3(ray.x, max(ray.y, 0.012), ray.z)));
  return mix(color, mix(haze, far, smoothstep(0.0, 0.7, faded)) * hidden, faded);
}

// The light of the letters. To the clouds around them they are one long, soft lamp.
vec3 fromLetters(vec3 p, float blur) {
  vec2 size = titleSize * titleLetter;
  vec3 way = titleAt - p;
  way.xy = sign(way.xy) * max(abs(way.xy) - size * vec2(0.44, 0.25), 0.0);
  float away = length(way);
  vec3 arrives = titleGlow * LETTERS * size.y / (size.y + 3.0 * away) / (1.0 + 0.02 * away * away);
  if (arrives.g < 0.001) return vec3(0.0);
  return arrives * exp(-3.0 * cloudAt(p + way * min(0.2 / away, 1.0), blur + 1.0, 1));
}

// The light that a bit of cloud at this place sends to the camera.
vec3 lightAt(vec3 p, vec3 ray, float t, float blur, vec3 onward) {
  float reach = 0.22 + t * 0.03;
  float through = textureLod(lit, inBlock(p + sun * reach), 0.0).b;
  // In deep shade nothing is left to look for. Leaving out the last little bit everywhere hides where that begins.
  vec3 straight = max(onward * pow(vec3(through), STOPS / SOFT) - 0.004, 0.0);
  if (straight.x + straight.y + straight.z > 0.0) straight *= exp(-STOPS * closeBy(p, reach, blur));
  // Light that was scattered many times comes from a little deeper inside.
  vec2 around = textureLod(lit, inBlock(p + ray * 0.25), 0.0).rg;
  vec3 here = sunlight * (straight.x + straight.y + straight.z + PASSED * around.r)
    + SKYLIGHT * mix(shadeLow, shadeHigh, around.g) + fromLetters(p, blur);
  // Deep in the gaps everything sinks into blue haze.
  return mix(here, below, veil * smoothstep(0.6, -1.8, p.y));
}

// The steps of a ray get longer with the distance. `n` counts them, also in parts.
float distanceAfter(float n) { return (exp(n * LONGER) - 1.0) * SHORTEST / LONGER; }
float stepsUntil(float t) { return log(1.0 + t * LONGER / SHORTEST) / LONGER; }

void main() {
  vec2 screen = ((gl_FragCoord.xy + nudge) / pixels) * 2.0 - 1.0;
  vec3 ray = normalize(look * vec3(screen * lens, 1.0));

  float start = 0.0, end = FARTHEST;
  if (eye.y > ROOF) {
    if (ray.y >= 0.0) end = 0.0;
    else start = (ROOF - eye.y) / ray.y;
  } else if (ray.y > 0.0) end = min(end, (ROOF - eye.y) / ray.y);
  if (ray.y < 0.0) end = min(end, (FLOOR - eye.y) / ray.y);

  float shows = 1.0, reach = 0.0, seen = 0.0;
  vec3 color = vec3(0.0);
  float title = ray.z < 0.0 ? (eye.z - titleAt.z) / -ray.z : 1e6;
  front = vec4(0.0, 0.0, 0.0, 1.0);
  bool passed = false;
  vec3 onward = towardsCamera(ray);

  // In clear air and in mist all steps stand on one ladder, and the grain moves the whole ladder by up to
  // one step. So the steps of all frames together leave no gaps and show no rings.
  float n = stepsUntil(start), last = stepsUntil(end);
  n += max(1.0, (last - n) / (ON_THE_WAY * float(steps))) * grain(gl_FragCoord.xy);
  float t = distanceAfter(n), before = t, denseBefore = 0.0, size = 0.0;
  vec3 lightBefore = vec3(0.0);
  for (int i = 0; i < 200; i++) {
    if (i >= steps || t >= end || shows < 0.01) break;
    if (!passed && t > title) {
      passed = true;
      front = vec4(throughAir(color, 1.0 - shows, reach / max(seen, 0.001), ray), shows);
    }
    vec3 p = eye + ray * t;
    // The fewer steps are left, the wider they get. So every ray gets to the end, and no cloud is missing.
    float wide = max(1.0, (last - n) / (ON_THE_WAY * float(steps - i)));
    float rung = (SHORTEST + LONGER * t) * wide;
    if (size == 0.0) {
      float skip = floor(stepsUntil(t + clearAround(p)) - n);
      if (skip > wide) { before = t; denseBefore = 0.0; n += skip; t = distanceAfter(n); continue; }
    }
    float blur = log2((max(t, 0.01) * finest.x + finest.y) * float(textureSize(shapes, 0).x) / TILE);
    float dense = cloudAt(p, blur, 2);
    if (dense > THIN && size == 0.0) {
      // The ray has just run into a cloud. Go back and look for its edge in small steps.
      size = max((t - before) * 0.25, rung * 0.1);
      if (t > before) { t = before + size; continue; }
    }
    if (dense + denseBefore > 0.0) {
      vec3 here = dense > 0.0 ? lightAt(p, ray, t, blur, onward) : lightBefore;
      // Between two steps the cloud and its light change evenly. What the nearer half hides counts less of the farther half.
      float thick = 0.5 * (dense + denseBefore) * (t - before) * THICKNESS;
      float gone = 1.0 - exp(-thick);
      float later = thick > 0.001 ? gone / thick - (1.0 - gone) : 0.5 * gone;
      float a = (gone - later) * denseBefore, b = later * dense;
      color += shows * gone * (a * lightBefore + b * here) / max(a + b, 1e-6);
      reach += shows * gone * mix(before, t, 0.5);
      seen += shows * gone;
      shows *= 1.0 - gone;
      lightBefore = here;
    }
    before = t;
    denseBefore = dense;
    if (dense > THIN) size = clamp(0.7 / (THICKNESS * dense), rung * 0.1, rung);
    else if (size > 0.0) size = size < rung ? size * 1.7 : 0.0;
    if (size > 0.0) t += size;
    else { n += floor(stepsUntil(t) - n + 0.01) + wide; t = distanceAfter(n); }
  }
  if (seen > 0.0) {
    reach /= seen;
    color = throughAir(color, 1.0 - shows, reach, ray);
  }
  if (!passed) front = vec4(color, shows);
  light = vec4(color, shows);
  distance_ = vec4(seen > 0.0 ? reach : FARTHEST, 0.0, 0.0, 1.0);
}
