// One slice of the 3D block of cloud shapes.
in vec2 uv;
out vec4 color;
uniform float slice;

void main() {
  vec3 p = vec3(uv, slice);
  float soft = hills(p, 4) * 0.6 + hills(p, 8) * 0.3 + hills(p, 16) * 0.15;
  color = vec4(domes(p, 4), domes(p, 8), domes(p, 16), clamp(soft * 0.5 + 0.5, 0.0, 1.0));
}
