// The cloud deck seen from straight above:
// red = how high its top is, green = how much it stands out from what is around it (0 = deep in a fold),
// blue = how flat the top is (1 = level, less on slopes), alpha = large soft swells, from 0 to 1.
in vec2 uv;
out vec4 color;

// Wide, low cushions side by side, with smaller ones on them. All of them end at about the height TOP.
float topAt(vec2 at) {
  at += vec2(hills(vec3(at, 0.13), 5), hills(vec3(at, 0.71), 5)) * 0.04;
  float big = heads(vec3(at, 0.22), 9), middle = heads(vec3(at, 0.58), 19), small = heads(vec3(at, 0.83), 41);
  return TOP - 0.55 + big * 0.36 + (middle - 0.5) * mix(0.20, 0.34, big) + (small - 0.5) * mix(0.02, 0.07, middle);
}

void main() {
  const float near = 0.002;
  vec2 slope = vec2(topAt(uv + vec2(near, 0.0)) - topAt(uv - vec2(near, 0.0)),
                    topAt(uv + vec2(0.0, near)) - topAt(uv - vec2(0.0, near))) / (2.0 * near * SEA);
  // A place stands out if it is higher than a ring around it.
  float top = topAt(uv), around = 0.0;
  for (int i = 0; i < 8; i++) {
    float turn = float(i) * 0.7854;
    around += topAt(uv + vec2(cos(turn), sin(turn)) * 0.6 / SEA) / 8.0;
  }
  float swells = 0.5 + 0.5 * (hills(vec3(uv, 0.31), 5) + hills(vec3(uv, 0.47), 11) * 0.5);
  color = vec4(top, smoothstep(-0.18, 0.12, top - around), 1.0 / sqrt(1.0 + dot(slope, slope)), swells);
}
