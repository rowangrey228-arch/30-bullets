// What the light has to know about every place of the sea of clouds, seen from straight above:
// red = how high its ordinary heads are, green = how much it stands out from what is around it (0 = deep in a fold),
// blue = how flat it is (1 = level, less on slopes), alpha = the mounds that all this lies on, from 0 to 1.
in vec2 uv;
out vec4 color;
uniform sampler2D heights;

// The whole height at a place, or the average of a wider and wider patch around it.
float topAt(vec2 at, float blur) {
  vec4 here = textureLod(heights, at, blur);
  return here.r + here.g * HILLS;
}

void main() {
  float near = 1.0 / float(textureSize(heights, 0).x);
  vec2 slope = vec2(topAt(uv + vec2(near, 0.0), 0.0) - topAt(uv - vec2(near, 0.0), 0.0),
                    topAt(uv + vec2(0.0, near), 0.0) - topAt(uv - vec2(0.0, near), 0.0)) / (2.0 * near * SEA);
  // A head is compared with a small ring around it, and a mound with a wide one.
  float head = 0.0, mound = 0.0;
  for (int i = 0; i < 8; i++) {
    float turn = float(i) * 0.7854;
    vec2 way = vec2(cos(turn), sin(turn)) / SEA;
    head += topAt(uv + way * 0.8, 2.0) / 8.0;
    mound += topAt(uv + way * 3.0, 4.0) / 8.0;
  }
  float standsOut = smoothstep(-0.20, 0.14, topAt(uv, 0.0) - head) * mix(0.55, 1.0, smoothstep(-0.45, 0.25, topAt(uv, 3.0) - mound));
  vec2 here = textureLod(heights, uv, 0.0).rg;
  color = vec4(here.r, standsOut, 1.0 / sqrt(1.0 + dot(slope, slope)), here.g);
}
