// One slice of the 3D block of billows:
// red = heads on heads on heads, like cauliflower, green = threads and shreds,
// blue and alpha = soft swells that bend whatever is looked up next.
in vec2 uv;
out vec4 color;
uniform float slice;

// Thin threads: bright where two soft patterns cross their middle at the same time.
float threads(vec3 p, int cells) {
  vec2 off = vec2(hills(p + 0.17, cells), hills(p.zxy + 0.53, cells));
  return exp(-dot(off, off) * 9.0);
}

void main() {
  vec3 p = vec3(uv, slice);
  vec3 bend = vec3(hills(p, 4), hills(p.yzx + 0.31, 4), hills(p.zxy + 0.67, 4));
  vec3 q = p + bend * 0.035;
  float big = heads(q, 4), middle = heads(q, 8), small = heads(q + bend * 0.01, 17);
  // Small heads grow on the bulges and leave the folds between them soft.
  float lumps = big * 0.50 + middle * mix(0.14, 0.40, big) + small * mix(0.03, 0.15, middle);
  vec3 r = p + bend * 0.09;
  float torn = threads(r, 5) * 0.45 + threads(r, 9) * 0.35 + threads(r, 17) * 0.25;
  color = clamp(vec4(lumps * 1.22, torn, bend.xy * 0.5 + 0.5), 0.0, 1.0);
}
