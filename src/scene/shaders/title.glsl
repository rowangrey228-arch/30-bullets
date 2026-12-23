// The site's name as big solid letters that stand in the sky. For every pixel a
// short ray looks for the letters: their front, their cut edges and their sides.
uniform sampler2D letters;     // red = the letters, green = how far inside them, in letter heights
uniform vec3 titleAt;          // the middle of their front
uniform vec2 titleSize;        // of the whole picture, in letter heights
uniform float titleLetter;     // the height of one letter in the world
uniform float titleShown;
uniform vec3 titlePaint;       // how much of each color the paint gives back
uniform vec3 sunlight;         // the light of the scene, the same as for the clouds
uniform vec3 shadeHigh;
uniform vec3 shadeLow;

const float CUT = 0.010;       // how broad the rounded edges are, in letter heights
const float DEEP = 0.12;       // how thick the letters are

vec2 letterAt(vec2 p) {
  return textureLod(letters, p / titleSize + 0.5, 0.0).rg;
}

// How far a point is from the solid letters.
float fromLetters(vec3 p) {
  float off = -letterAt(p.xy).g;
  return max(max(off, -DEEP - p.z), (off + p.z + CUT) * 0.7071);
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
  const float reach = 0.012;
  vec2 outward = vec2(
    letterAt(p.xy - vec2(reach, 0.0)).g - letterAt(p.xy + vec2(reach, 0.0)).g,
    letterAt(p.xy - vec2(0.0, reach)).g - letterAt(p.xy + vec2(0.0, reach)).g);
  outward /= max(length(outward), 0.0001);

  float side = smoothstep(CUT, 0.0, inside);
  bool isSide = -p.z > max(CUT - inside, 0.0) + 0.006;
  vec3 normal = isSide ? vec3(outward, 0.0) : normalize(vec3(outward * side, 1.0));
  vec3 around = mix(shadeLow, shadeHigh, normal.y * 0.5 + 0.5);
  vec3 seen = titlePaint * (sunlight * max(dot(normal, sun), 0.0) + around);
  return vec4(isSide ? seen * mix(0.9, 0.55, smoothstep(0.0, DEEP, -p.z)) : seen, 1.0);
}

vec3 withTitle(vec3 behind, vec2 spot) {
  vec2 pixel = vec2(dFdx(spot.x), dFdy(spot.y));
  vec4 sum = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 shift = vec2(float(i) - 1.5, float((i * 2 + 1) % 5) - 2.0) * 0.25;
    sum += titleLight(normalize(look * vec3((spot + shift * pixel) * lens, 1.0)));
  }
  sum *= 0.25 * titleShown;
  return behind * (1.0 - sum.a) + sum.rgb;
}
