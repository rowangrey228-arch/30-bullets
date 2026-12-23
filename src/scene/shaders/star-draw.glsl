precision highp float;
in vec3 tint;
in float soft;
out vec4 color;

void main() {
  float away = length(gl_PointCoord * 2.0 - 1.0);
  float glow = exp(-away * away * mix(4.0, 9.0, soft)) + 0.12 * soft * exp(-away * 3.5);
  color = vec4(tint * glow * smoothstep(1.0, 0.8, away), 0.0);
}
