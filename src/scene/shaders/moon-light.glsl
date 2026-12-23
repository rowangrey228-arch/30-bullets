// The picture of the moon: the color of its ground, lit by the sun from the side.
precision highp float;

in vec2 uv;
out vec4 color;        // the square root of a third of the light, and how much of the pixel the moon covers

uniform sampler2D chart;      // where the dark plains are
uniform sampler2D ground;     // slope, height and brightness from all the craters and rays
uniform float fill;
uniform vec3 sunAt;           // the direction to the sun

const float STRENGTH = 1.05;  // how bright the moon is in the scene

float chance(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Soft random hills, and in yzw how steeply they rise.
vec4 hills(vec3 p) {
  vec3 i = floor(p), f = p - i;
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  float a = chance(i), b = chance(i + vec3(1, 0, 0)), c = chance(i + vec3(0, 1, 0)), d = chance(i + vec3(1, 1, 0));
  float e = chance(i + vec3(0, 0, 1)), g = chance(i + vec3(1, 0, 1)), h = chance(i + vec3(0, 1, 1)), k = chance(i + vec3(1, 1, 1));
  float k1 = b - a, k2 = c - a, k3 = e - a, k4 = a - b - c + d, k5 = a - c - e + h, k6 = a - b - e + g, k7 = -a + b + c - d + e - g - h + k;
  return vec4(a + k1 * u.x + k2 * u.y + k3 * u.z + k4 * u.x * u.y + k5 * u.y * u.z + k6 * u.z * u.x + k7 * u.x * u.y * u.z,
    du * vec3(k1 + k4 * u.y + k6 * u.z + k7 * u.y * u.z, k2 + k5 * u.z + k4 * u.x + k7 * u.z * u.x, k3 + k6 * u.x + k5 * u.y + k7 * u.x * u.y));
}

// The same at several sizes on top of each other, from -1 to 1.
vec4 rough(vec3 p, int sizes) {
  vec4 sum = vec4(0.0);
  float strength = 0.5, size = 1.0;
  for (int i = 0; i < 6; i++) {
    if (i >= sizes) break;
    vec4 one = hills(p * size + float(i) * 17.3);
    sum += strength * vec4(one.x * 2.0 - 1.0, one.yzw * 2.0 * size);
    strength *= 0.5;
    size *= 2.03;
  }
  return sum;
}

vec2 toPicture(vec2 at) {
  return at * fill * 0.5 + 0.5;
}

void main() {
  vec2 at = (uv * 2.0 - 1.0) / fill;
  float away = length(at);
  float pixel = 2.0 / (fill * float(textureSize(ground, 0).x));
  color = vec4(0.0);
  float covers = 1.0 - smoothstep(1.0 - 1.5 * pixel, 1.0, away);
  if (covers <= 0.0) return;
  at *= min(1.0, (1.0 - pixel) / away);
  vec3 p = vec3(at, sqrt(max(1.0 - dot(at, at), 0.0)));
  vec3 east = normalize(vec3(p.z, 0.0, -p.x)), north = cross(p, east);

  // The shores of the dark plains, frayed at every size.
  vec4 bendA = rough(p * 16.0, 5), bendB = rough(p * 16.0 + 71.0, 5);
  vec3 bent = normalize(p + (east * bendA.x + north * bendB.x) * 0.036);
  vec4 near = textureLod(chart, toPicture(bent.xy), 1.0);
  vec4 wide = textureLod(chart, toPicture(bent.xy), 3.5);
  float fray = rough(p * 40.0 + 9.0, 5).x;
  float plain = smoothstep(0.18, 0.80, near.r * 0.45 + wide.r * 0.55 + fray * 0.75);
  float dark = wide.g / max(wide.r, 0.04), blue = wide.b / max(wide.r, 0.04) * 2.0 - 1.0;

  vec4 land = textureLod(ground, uv, 0.0);
  float broad = rough(p * 5.0 + 31.0, 4).x, fine = rough(p * 60.0 + 3.0, 4).x;

  // How much light the ground throws back. The plains only half as much as the land.
  float landLight = 0.80 * (1.0 + 0.34 * broad + 0.42 * fine);
  float plainLight = mix(0.56, 0.27, clamp(dark, 0.0, 1.0)) * (1.0 + 0.22 * broad + 0.20 * fine);
  float light = mix(landLight, plainLight, plain);
  float dust = land.w * (1.0 + 0.5 * fray);
  light = dust > 0.0 ? mix(light, 1.45, 1.0 - exp(-dust * 0.6)) : mix(0.26, light, exp(dust));
  vec3 tone = mix(vec3(1.0, 0.965, 0.905), mix(vec3(1.03, 0.965, 0.875), vec3(0.94, 0.975, 1.0), blue * 0.5 + 0.5), plain * 0.8);

  // The slope of the ground, from the craters and from hills between them.
  vec4 small = rough(p * 34.0, 5);
  vec3 steep = small.yzw * mix(0.0052, 0.0008, plain) * 1.0;
  steep -= p * dot(steep, p);
  vec3 rise = east * land.x + north * land.y + steep;
  vec3 n = normalize(p - rise);

  // The moon throws light back in a way of its own: no darker towards the edge.
  float toSun = max(dot(n, sunAt), 0.0), toUs = max(n.z, 0.05);
  float shine = mix(toSun, 2.0 * toSun / (toSun + toUs), 0.62);

  // Long shadows where the sun stands low.
  float high = dot(p, sunAt);
  if (high < 0.42 && high > -0.06) {
    float lit = 1.0, stride = 0.0045;
    for (int i = 1; i <= 24; i++) {
      float gone = stride * float(i) * (0.5 + 0.04 * float(i));
      vec3 q = p * (1.0 + land.z + 0.00012) + sunAt * gone;
      float over = length(q) - 1.0;
      vec3 there = q / (1.0 + over);
      if (there.z < 0.02) break;
      float hill = textureLod(ground, toPicture(there.xy), 0.0).z;
      lit = min(lit, 1.0 - smoothstep(0.0, 0.00035 + gone * 0.004, hill - over));
    }
    shine *= lit;
  }

  color = vec4(sqrt(clamp(STRENGTH * light * shine * tone / 3.0, 0.0, 1.0)) * covers, covers);
}
