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
uniform vec3 titleAt;       // where the title stands
uniform vec3 haze;
uniform float veil;         // how much blue haze lies in the gaps
uniform sampler3D lit;      // the light in the clouds, see cloud-light.glsl
uniform vec4 block;

const float THICKNESS = 9.0;
const float SOFT = 0.28;    // these two are the same as in cloud-light.glsl
const float NEARNESS = 3.0;
const float CRISP = 3.2;    // how much of the thickness stops light that comes straight from the sun
const float LONG = 10.0;     // how dark the long shadows are
const float DIRECT = 2.0;   // how much light comes straight from the sun,
const float GLOW = 0.10;    // how much shines through thin parts,
const float PASSED = 0.06;  // how much the clouds pass on to each other,
const float SKYLIGHT = 0.65; // and how much of the sky's light they catch
const float HAZE_REACH = 0.03;
const float FARTHEST = 70.0;
const float SHORTEST = 0.035;  // the first step of a ray
const float LONGER = 0.022;    // how much longer the steps get on the way

vec3 inBlock(vec3 p) {
  float away = max(block.x - p.z, 0.0);
  return vec3(0.5 + 0.5 * p.x / (block.y * away + block.z), (p.y - FLOOR) / (ROOF - FLOOR), log(1.0 + away / NEARNESS) * block.w);
}

// How much cloud lies between a point and the sun, close to the point. The block knows the rest.
float closeBy(vec3 p, float reach, float blur) {
  return reach * (0.20 * cloudAt(p + sun * reach * 0.10, blur, 1)
                + 0.32 * cloudAt(p + sun * reach * 0.36, blur + 0.5, 1)
                + 0.48 * cloudAt(p + sun * reach * 0.76, blur + 1.0, 1));
}

float towardSun(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}

float grain(vec2 at) {
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))) + turn);
}

// Air in front of the clouds: bluish close by, the color of the horizon far away.
vec3 throughAir(vec3 color, float hidden, float reach, vec3 ray) {
  float faded = 1.0 - exp(-pow(reach * HAZE_REACH, 1.4));
  vec3 far = skyAt(normalize(vec3(ray.x, max(ray.y, 0.012), ray.z)));
  return mix(color, mix(haze, far, smoothstep(0.0, 0.7, faded)) * hidden, faded);
}

// The light that a bit of cloud at this place sends to the camera.
vec3 lightAt(vec3 p, vec3 ray, float t, float blur, float scattered) {
  float reach = 0.25 + t * 0.035;
  float close = closeBy(p, reach, blur) * THICKNESS;
  float through = textureLod(lit, inBlock(p + sun * reach), 0.0).b;
  // Light that was scattered many times comes from a little deeper inside.
  vec2 around = textureLod(lit, inBlock(p + ray * 0.35), 0.0).rg;
  float straight = DIRECT * scattered * exp(-CRISP * close) * pow(through, LONG) + GLOW * exp(-SOFT * close) * through;
  vec3 here = sunlight * (straight + PASSED * around.r) + SKYLIGHT * mix(shadeLow, shadeHigh, around.g);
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
  float c = dot(ray, sun);
  float scattered = 0.30 * towardSun(c, 0.72) + 0.55 * towardSun(c, 0.1) + 0.15 * towardSun(c, -0.3);

  // All steps stand on one ladder, and the grain moves the whole ladder by up to
  // one step. So the steps of all frames together leave no gaps and show no rings.
  float n = floor(stepsUntil(start)) + grain(gl_FragCoord.xy);
  float t = distanceAfter(n), before = t, denseBefore = 0.0, stride = 1.0;
  vec3 lightBefore = vec3(0.0);
  for (int i = 0; i < 200; i++) {
    if (i >= steps || t >= end || shows < 0.01) break;
    if (!passed && t > title) {
      passed = true;
      front = vec4(throughAir(color, 1.0 - shows, reach / max(seen, 0.001), ray), shows);
    }
    vec3 p = eye + ray * t;
    if (denseBefore <= 0.0) {
      float skip = floor(stepsUntil(t + clearAround(p)) - n);
      if (skip > stride) { before = t; n += skip; t = distanceAfter(n); continue; }
    }
    float blur = max(0.0, log2((t * finest.x + finest.y) * float(textureSize(shapes, 0).x) / TILE));
    float dense = cloudAt(p, blur, 2);
    if (dense > 0.0 && stride > 1.0) {
      // Just inside a cloud after a long step: go back, so that its edge stays fine.
      stride = 1.0;
      n -= 1.0;
      t = distanceAfter(n);
      continue;
    }
    if (dense + denseBefore > 0.0) {
      vec3 here = dense > 0.0 ? lightAt(p, ray, t, blur, scattered) : lightBefore;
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
    stride = dense > 0.0 ? 1.0 : 2.0;
    denseBefore = dense;
    before = t;
    n += stride;
    t = distanceAfter(n);
  }
  if (seen > 0.0) {
    reach /= seen;
    color = throughAir(color, 1.0 - shows, reach, ray);
  }
  if (!passed) front = vec4(color, shows);
  light = vec4(color, shows);
  distance_ = vec4(seen > 0.0 ? reach : FARTHEST, 0.0, 0.0, 1.0);
}
