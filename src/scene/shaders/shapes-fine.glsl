// One slice of the small 3D block of fine detail: red = small heads, green = fine threads.
in vec2 uv;
out vec4 color;
uniform float slice;

void main() {
  vec3 p = vec3(uv, slice);
  vec3 bend = vec3(hills(p, 3), hills(p.yzx + 0.31, 3), hills(p.zxy + 0.67, 3));
  vec3 q = p + bend * 0.05;
  float big = heads(q, 3), middle = heads(q, 6), small = heads(q, 12);
  float lumps = big * 0.50 + middle * mix(0.14, 0.40, big) + small * mix(0.06, 0.30, middle);
  vec2 off = vec2(hills(q, 5), hills(q.zxy + 0.53, 5));
  vec2 fine = vec2(hills(q, 10), hills(q.zxy + 0.53, 10));
  float torn = exp(-dot(off, off) * 9.0) * 0.6 + exp(-dot(fine, fine) * 9.0) * 0.4;
  color = clamp(vec4(lumps * 1.15, torn, bend.xy * 0.5 + 0.5), 0.0, 1.0);
}
