// The picture of the moon: the color of its ground, lit by the sun from the side.
precision highp float;

in vec2 uv;
out vec4 color;        // the square root of a third of the light, and how much of the pixel the moon covers

uniform sampler2D chart;      // where the dark plains are
uniform sampler2D ground;     // slope, height and brightness from all the craters and rays
uniform float fill;
uniform vec3 sunAt;           // the direction to the sun

const float STRENGTH = 0.84;  // how bright the moon is in the scene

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
vec4 rough(vec3 p, int sizes, float fade) {
  vec4 sum = vec4(0.0);
  float strength = 1.0 - fade, size = 1.0;
  for (int i = 0; i < 6; i++) {
    if (i >= sizes) break;
    vec4 one = hills(p * size + float(i) * 17.3);
    sum += strength * vec4(one.x * 2.0 - 1.0, one.yzw * 2.0 * size);
    strength *= fade;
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

  // The shores of the dark plains. Hills stand out of the lava there, more and more of them towards the land,
  // so that dark and bright are mixed at every size: here more (torn), there less.
  vec4 bendA = rough(p * 9.0, 5, 0.58), bendB = rough(p * 9.0 + 71.0, 5, 0.58);
  vec3 bent = normalize(p + (east * bendA.x + north * bendB.x) * 0.045);
  vec4 near = textureLod(chart, toPicture(bent.xy), 1.5);
  vec4 wide = textureLod(chart, toPicture(bent.xy), 4.5);
  vec4 there = wide / max(wide.r, 0.04);
  float dark = there.g * DARKEST, blue = there.b * 2.0 - 1.0, torn = there.a;
  float fray = rough(p * 17.0 + 9.0, 5, 0.74).x;
  float lava = mix(near.r, wide.r, 0.35 + 0.45 * torn) + fray * (0.30 + 0.75 * torn);
  float plain = smoothstep(0.24 - 0.16 * torn, 0.78 + 0.16 * torn, lava);

  // How much light the ground throws back. The plains only a third as much as the land.
  vec4 land = textureLod(ground, uv, 0.0);
  float broad = rough(p * 5.0 + 31.0, 4, 0.7).x, fine = rough(p * 21.0 + 3.0, 6, 0.86).x;
  float landLight = 1.0 * (1.0 + 0.24 * broad + 1.0 * fine);
  float plainLight = mix(0.60, 0.31, dark) * (1.0 + 0.45 * broad + 0.85 * fine);
  float light = mix(landLight, plainLight, plain);
  float dust = land.w * (1.0 + 0.8 * fray);
  light = dust > 0.0 ? mix(light, 2.5, 1.0 - exp(-dust * 0.5)) : mix(0.28, light, exp(dust));
  vec3 tone = mix(vec3(1.0, 0.955, 0.875), mix(vec3(1.03, 0.955, 0.835), vec3(0.97, 0.97, 0.95), blue * 0.5 + 0.5), plain * 0.85);

  // The slope of the ground: craters, and hills of every size between them.
  vec3 steep = rough(p * 13.0, 4, 0.44).yzw * mix(0.060, 0.012, plain);
  steep -= p * dot(steep, p);
  vec3 rise = east * land.x + north * land.y + steep;
  vec3 n = normalize(p - rise);

  // The moon throws light back in a way of its own: no darker towards the edge.
  float toSun = max(dot(n, sunAt), 0.0), toUs = max(n.z, 0.24);
  float shine = mix(toSun, 2.0 * toSun / (toSun + toUs), 0.62);

  // Long shadows where the sun stands low. Behind the day-night line only high rims still catch its light.
  float high = dot(p, sunAt);
  if (high < 0.42) {
    float lit = smoothstep(-0.05, -0.03, high), stride = 0.0045;
    for (int i = 1; i <= 24; i++) {
      if (lit <= 0.0) break;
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
