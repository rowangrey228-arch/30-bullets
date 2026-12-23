// The clouds. For every pixel a ray walks through the cloud layer, collecting
// light on the way. The layer is a hilly surface covered in billows, so the
// distance to it is roughly known and empty air is crossed in big steps.
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 uv;
layout(location = 0) out vec4 light;    // color of the clouds, and how much of what is behind them shows
layout(location = 1) out vec4 front;    // the same, but only what floats in front of the title
layout(location = 2) out vec4 distance_; // how far away they are

#include sky

uniform sampler3D shapes;
uniform mat3 look;          // right, up and forward
uniform vec2 lens;
uniform vec2 pixels;
uniform vec2 nudge;         // moves the rays by less than a pixel, differently every frame
uniform float turn;         // counts frames, so the grain differs every frame
uniform int steps;          // how many steps a ray may take, and how many towards the sun
uniform int sunSteps;
uniform vec3 path;          // where the way down starts (x and z), and how wide it is
uniform vec3 lamp;           // where the light comes from, a little higher than the sun itself
uniform vec3 sunlight;
uniform vec3 shadeHigh;
uniform vec3 shadeLow;
uniform vec3 titleAt;       // where the title stands
uniform vec4 towers[3];     // tall clouds: x, z, height and width
uniform float thickness;
uniform float hazeReach;
uniform vec3 haze;
uniform float veil;         // how much blue haze lies in the gaps

const float ROOF = 4.6;     // nothing is higher than this
const float MAP_SIZE = 30.0;
const float TILE = 4.2;
const float FARTHEST = 70.0;
const float FLOOR = -4.2;   // and nothing lower than this

// How deep a point is inside the clouds. Negative means outside.
float depthAt(vec3 p, float blur, bool fine) {
  vec2 at = p.xz + drift;
  vec4 m = textureLod(map, at / MAP_SIZE, blur);
  float roof = mix(-0.6, 0.55 + m.r * 1.5, smoothstep(0.34, 0.56, m.g));
  for (int i = 0; i < 3; i++) {
    vec2 off = (p.xz - towers[i].xy) / towers[i].w;
    roof = max(roof, towers[i].z * (1.0 - dot(off, off) * (0.55 + 0.9 * m.r)));
  }
  float layer = min(roof - p.y, p.y + 0.15);
  // Below the layer hang loose clouds, fewer and fewer on the way down.
  float under = textureLod(map, (at.yx + p.y * vec2(0.9, -0.5)) / 9.0, blur + 1.0).r;
  float loose = min((under - 0.62) * 1.5 + p.y * 0.12, 0.3 - p.y);
  float depth = max(layer, loose);
  // The way down: thinner air with clouds on both sides.
  float side = length((p.xz - path.xy - vec2(0.0, p.y * SLOPE)) * vec2(1.0, 0.7));
  depth = min(depth, mix(9.0, side - path.z, smoothstep(2.6, 1.8, p.y)));
  if (depth < -0.75) return depth + 0.45;

  vec3 q = vec3(at.x, p.y, at.y) / TILE;
  q += (m.a - 0.5) * 0.12;
  vec3 n = textureLod(shapes, q, blur).rgb;
  depth += (n.r * 0.62 + n.g * 0.30 + n.b * 0.16 - 0.62) * 0.85;
  if (fine && depth > -0.12) {
    vec3 f = textureLod(shapes, q.zxy * 4.7 + 0.37, blur + 1.0).rgb;
    depth += (f.r * 0.6 + f.g * 0.32 + f.b * 0.22 - 0.62) * 0.24;
  }
  return depth;
}

float thicknessAt(float depth, float soft) {
  return smoothstep(0.0, soft, depth);
}

// How much of the sun's light reaches a point. Few steps or many, they always
// reach equally far, so the shadows stay equally dark.
float shadow(vec3 p, float blur) {
  float walked = 0.05, blocked = 0.0;
  float grow = pow(25.0, 1.0 / float(sunSteps)) - 1.0;
  for (int i = 0; i < sunSteps; i++) {
    float size = walked * grow;
    walked += size;
    blocked += thicknessAt(depthAt(p + lamp * walked, blur + 2.5 * float(i) / float(sunSteps), i < 2), 0.22) * size;
  }
  return blocked * thickness;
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
  float faded = 1.0 - exp(-pow(reach * hazeReach, 1.4));
  vec3 far = sunset(normalize(vec3(ray.x, max(ray.y, 0.012), ray.z)));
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
  if (end > t) {
    float random = grain(gl_FragCoord.xy);
    float before = t;
    t += random * max(0.04, t * 0.04);
    float c = dot(ray, sun);
    float bright = 0.30 * towardSun(c, 0.72) + 0.55 * towardSun(c, 0.1) + 0.15 * towardSun(c, -0.3);
    bright = min(bright, 2.4);
    bool inside = false;
    for (int i = 0; i < steps && t < end && shows > 0.015; i++) {
      if (!passed && t > title) {
        passed = true;
        front = vec4(throughAir(color, 1.0 - shows, reach / max(seen, 0.001), ray), shows);
      }
      vec3 p = eye + ray * t;
      float blur = max(0.0, log2(t * 2.0 * lens.y / pixels.y * float(textureSize(shapes, 0).x) / TILE));
      float depth = depthAt(p, blur, true);
      if (depth <= 0.0) {
        inside = false;
        before = t;
        t += max(-depth * 0.62, max(0.03, t * 0.030));
        continue;
      }
      if (!inside) {
        // Just crossed the surface. Find it more exactly, so no steps show.
        float a = before, b = t;
        for (int k = 0; k < 4; k++) {
          float middle = (a + b) * 0.5;
          if (depthAt(eye + ray * middle, blur, true) > 0.0) b = middle; else a = middle;
        }
        t = b;
        inside = true;
        p = eye + ray * t;
        depth = max(depthAt(p, blur, true), 0.0);
      }
      float size = max(0.045, t * 0.011);
      float soft = mix(0.34, 0.10, smoothstep(0.2, 2.5, t));
      float dense = thicknessAt(depth + size * 0.5, soft);
      float tau = shadow(p, blur);
      // Light that bounces around inside reaches deeper than direct light.
      float direct = exp(-tau) * bright + 0.10 * exp(-tau * 0.25);
      // Light from the sky above, dimmer in the folds between the billows.
      float over = max(depthAt(p + vec3(0.0, 0.16, 0.0), blur, false), 0.0) + max(depthAt(p + vec3(0.0, 0.5, 0.0), blur + 1.0, false), 0.0);
      float open = exp(-over * 2.4);
      vec3 here = sunlight * direct + mix(shadeLow, shadeHigh, open);
      // Deep in the gaps everything sinks into blue haze.
      here = mix(here, below, veil * smoothstep(0.9, -1.6, p.y));
      float hides = 1.0 - exp(-dense * size * thickness);
      color += shows * hides * here;
      reach += shows * hides * t;
      seen += shows * hides;
      shows *= 1.0 - hides;
      t += size * (0.75 + 0.5 * random);
    }
    if (seen > 0.0) {
      reach /= seen;
      color = throughAir(color, 1.0 - shows, reach, ray);
    }
    if (!passed && t < title) front = vec4(color, shows);
  }
  light = vec4(color, shows);
  distance_ = vec4(seen > 0.0 ? reach : FARTHEST, 0.0, 0.0, 1.0);
}
