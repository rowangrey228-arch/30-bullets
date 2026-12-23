// The light in the clouds. For every pixel a ray walks through the cloud layer
// and collects light on the way. Where the clouds are is said by cloud-shape.glsl.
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
uniform float turn;         // counts frames, so the grain differs every frame
uniform int steps;          // how many steps a ray may take, and how many towards the sun
uniform int sunSteps;
uniform vec3 sunlight;
uniform vec3 shadeHigh;
uniform vec3 shadeLow;
uniform vec3 titleAt;       // where the title stands
uniform vec3 haze;
uniform float veil;         // how much blue haze lies in the gaps

const float THICKNESS = 9.0;
const float HAZE_REACH = 0.03;
const float FARTHEST = 70.0;

// How much cloud stands between a point and the sun. Few steps or many, they
// always reach equally far, so the shadows stay equally dark.
float shadow(vec3 p, float blur) {
  float walked = 0.05, blocked = 0.0;
  float grow = pow(25.0, 1.0 / float(sunSteps)) - 1.0;
  for (int i = 0; i < sunSteps; i++) {
    float size = walked * grow;
    walked += size;
    blocked += cloudAt(p + sun * walked, blur + 2.5 * float(i) / float(sunSteps), 1) * size;
  }
  return blocked * THICKNESS;
}

float towardSun(float c, float g) {
  float k = 1.0 + g * g - 2.0 * g * c;
  return (1.0 - g * g) / (k * sqrt(k));
}

float grain(vec2 at) {
  return fract(52.9829189 * fract(dot(at + 5.588238 * turn, vec2(0.06711056, 0.00583715))));
}

// Air in front of the clouds: bluish close by, the color of the horizon far away.
vec3 throughAir(vec3 color, float hidden, float reach, vec3 ray) {
  float faded = 1.0 - exp(-pow(reach * HAZE_REACH, 1.4));
  vec3 far = skyAt(normalize(vec3(ray.x, max(ray.y, 0.012), ray.z)));
  return mix(color, mix(haze, far, smoothstep(0.0, 0.7, faded)) * hidden, faded);
}

void main() {
  vec2 screen = ((gl_FragCoord.xy + nudge) / pixels) * 2.0 - 1.0;
  vec3 ray = normalize(look * vec3(screen * lens, 1.0));

  float t = 0.0, end = FARTHEST;
  if (eye.y > ROOF) {
    if (ray.y >= 0.0) end = 0.0;
    else t = (ROOF - eye.y) / ray.y;
  } else if (ray.y > 0.0) end = min(end, (ROOF - eye.y) / ray.y);
  if (ray.y < 0.0) end = min(end, (FLOOR - eye.y) / ray.y);

  float shows = 1.0, reach = 0.0, seen = 0.0;
  vec3 color = vec3(0.0);
  float title = ray.z < 0.0 ? (eye.z - titleAt.z) / -ray.z : 1e6;
  front = vec4(0.0, 0.0, 0.0, 1.0);
  bool passed = false;
  float random = grain(gl_FragCoord.xy);
  float c = dot(ray, sun);
  float bright = 0.30 * towardSun(c, 0.72) + 0.55 * towardSun(c, 0.1) + 0.15 * towardSun(c, -0.3);
  bool near = false;
  for (int i = 0; i < 160; i++) {
    if (i >= steps || t >= end || shows < 0.02) break;
    if (!passed && t > title) {
      passed = true;
      front = vec4(throughAir(color, 1.0 - shows, reach / max(seen, 0.001), ray), shows);
    }
    vec3 p = eye + ray * t;
    float size = max(0.06, t * 0.024);
    float clear = clearAround(p);
    if (clear > size) { t += clear; near = false; continue; }
    // Every ray begins at another spot, and every frame at a third one, so that the steps don't show as rings.
    if (!near) { near = true; t += size * 1.4 * random; p = eye + ray * t; }
    float blur = max(0.0, log2(t * 2.0 * lens.y / pixels.y * float(textureSize(shapes, 0).x) / TILE));
    float dense = cloudAt(p, blur, 2);
    if (dense > 0.02) {
      float tau = shadow(p, blur);
      // Light that bounces around inside reaches deeper than direct light.
      float direct = exp(-tau) * bright + 0.22 * exp(-tau * 0.25);
      // Light from the sky above, dimmer in the folds between the billows.
      float over = cloudAt(p + vec3(0.0, 0.2, 0.0), blur, 1) * 0.2 + cloudAt(p + vec3(0.0, 0.6, 0.0), blur + 1.0, 0) * 0.5;
      vec3 here = sunlight * direct + mix(shadeLow, shadeHigh, exp(-over * 3.0));
      // Deep in the gaps everything sinks into blue haze.
      here = mix(here, below, veil * smoothstep(0.6, -1.8, p.y));
      float hides = 1.0 - exp(-dense * size * THICKNESS);
      color += shows * hides * here;
      reach += shows * hides * t;
      seen += shows * hides;
      shows *= 1.0 - hides;
    }
    t += dense > 0.02 ? size * (1.0 + shows * 0.4) : max(size * 1.6, clear);
  }
  if (seen > 0.0) {
    reach /= seen;
    color = throughAir(color, 1.0 - shows, reach, ray);
  }
  if (!passed) front = vec4(color, shows);
  light = vec4(color, shows);
  distance_ = vec4(seen > 0.0 ? reach : FARTHEST, 0.0, 0.0, 1.0);
}
