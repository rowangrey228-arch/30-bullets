// The sea of clouds seen from straight above: red = how high its ordinary heads are, all of them below TOP,
// green = the mounds and ridges that all this lies on, from 0 (in a valley) to 1.
in vec2 uv;
out vec4 color;

void main() {
  // Nothing in nature is quite round or quite straight.
  vec2 at = uv + vec2(hills(vec3(uv, 0.13), 7), hills(vec3(uv, 0.71), 7)) * 0.03;
  at += vec2(hills(vec3(uv, 0.37), 19), hills(vec3(uv, 0.87), 19)) * 0.009;

  // Broad mounds, long ridges between them, and here and there a big, round heap of heads.
  float broad = 0.5 + 0.5 * hills(vec3(at, 0.19), 6);
  float ridge = 1.0 - abs(hills(vec3(at.x + at.y, 2.0 * at.y, 0.44), 5));
  float heap = smoothstep(0.35, 1.0, cushions(vec3(at, 0.66), 13));
  float mounds = smoothstep(0.35, 0.95, broad * 0.75 + ridge * ridge * 0.25);
  mounds = mounds * mix(0.65, 1.0, heap) + 0.35 * heap * (1.0 - mounds);

  // Heads of many sizes side by side, the bigger ones on the mounds.
  float big = heads(vec3(at, 0.22), 14), middle = heads(vec3(at, 0.58), 31), small = heads(vec3(at, 0.83), 73);
  float low = 0.62 - big * 0.42 - (middle - 0.4) * mix(0.12, 0.34, big) - (small - 0.4) * mix(0.02, 0.10, middle);
  color = vec4(TOP - 0.62 * (1.0 - exp(-max(low, 0.0) / 0.62)), mounds, 0.0, 1.0);
}
