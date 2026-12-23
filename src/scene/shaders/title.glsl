// The site's name as big solid letters that stand in the sky. For every pixel a
// short ray looks for the letters: their front, their cut edges and their sides.
uniform sampler2D letters;     // red = the letters, green = how far inside them, in letter heights
uniform vec3 titleAt;          // the middle of their front
uniform vec2 titleSize;        // of the whole picture, in letter heights
uniform float titleLetter;     // the height of one letter in the world
uniform float titleShown;
uniform vec3 titleHead;        // the light on the faces, from the head of the title
uniform vec3 titleFoot;        // to its foot, where the clouds glow
uniform vec3 titleMetal;
uniform vec3 titleSky;         // light from straight above, and from the clouds below
uniform vec3 titleClouds;
uniform vec3 titleGold;        // the sides that face the sunset, and those that don't
uniform vec3 titleShade;

const float CUT = 0.014;       // how broad the cut edges are, in letter heights
const float DEEP = 0.11;       // how thick the letters are

vec2 letterAt(vec2 p) {
  return textureLod(letters, p / titleSize + 0.5, 0.0).rg;
}

// How far a point is from the solid letters.
float fromLetters(vec3 p) {
  float off = -letterAt(p.xy).g;
  return max(max(off, -DEEP - p.z), (off + p.z + CUT) * 0.7071);
}

// The world as the polished edges mirror it.
vec3 mirrored(vec3 to) {
  vec3 light = sunset(normalize(vec3(to.x, max(to.y, 0.0) + 0.015, to.z)));
  light = mix(light, titleSky, smoothstep(0.15, 0.95, to.y));
  return mix(light, titleClouds, smoothstep(0.05, -0.55, to.y));
}

vec4 titleLight(vec3 ray) {
  vec3 from = (eye + ray * (eye.z - titleAt.z) / -ray.z - titleAt) / titleLetter;
  if (abs(from.x) * 2.0 > titleSize.x || abs(from.y) * 2.0 > titleSize.y) return vec4(0.0);
  vec3 p = from;
  float t = 0.0, last = DEEP / -ray.z;
  bool hit = false;
  for (int i = 0; i < 30 && t < last; i++) {
    p = from + ray * t;
    float off = fromLetters(p);
    if (off < 0.0012) { hit = true; break; }
    t += max(off, 0.002);
  }
  if (!hit) return vec4(0.0);

  float inside = letterAt(p.xy).g;
  const float reach = 0.016;
  vec2 outward = vec2(
    letterAt(p.xy - vec2(reach, 0.0)).g - letterAt(p.xy + vec2(reach, 0.0)).g,
    letterAt(p.xy - vec2(0.0, reach)).g - letterAt(p.xy + vec2(0.0, reach)).g);
  outward /= max(length(outward), 0.0001);

  if (-p.z > max(CUT - inside, 0.0) + 0.006) {
    float warm = smoothstep(-0.7, 0.9, outward.x * 0.7 - outward.y * 0.7);
    return vec4(mix(titleShade, titleGold, warm) * mix(1.0, 0.16, smoothstep(0.0, DEEP * 0.9, -p.z)), 1.0);
  }
  vec3 edge = mirrored(reflect(ray, normalize(vec3(outward, 1.0)))) * titleMetal;
  float high = clamp(p.y / (titleSize.y - 0.45) + 0.5, 0.0, 1.0);
  vec3 face = mix(titleFoot, titleHead, high);
  return vec4(mix(edge, face, smoothstep(CUT - 0.003, CUT + 0.003, inside)), 1.0);
}

vec3 withTitle(vec3 behind, vec2 spot) {
  vec2 pixel = vec2(dFdx(spot.x), dFdy(spot.y));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 shift = vec2(float(i) - 1.5, float((i * 2 + 1) % 5) - 2.0) * 0.25;
    sum += titleLight(normalize(look * vec3((spot + shift * pixel) * lens, 1.0)));
  }
  sum *= 0.25 * titleShown;
  // Light from behind bleeds over the edges, most of all near the sun.
  vec3 ray = normalize(look * vec3(spot * lens, 1.0));
  vec2 p = ((eye + ray * (eye.z - titleAt.z) / -ray.z - titleAt) / titleLetter).xy;
  float inside = all(lessThan(abs(p) * 2.0, titleSize)) ? max(letterAt(p).g, 0.0) : 0.0;
  float near = max(dot(ray, sun), 0.0);
  vec3 bleed = behind * 0.30 * exp(-inside / 0.04) + sunGlow * (0.09 * pow(near, 30.0) + 0.4 * pow(near, 260.0));
  return behind * (1.0 - sum.a) + sum.rgb + bleed * sum.a;
}
