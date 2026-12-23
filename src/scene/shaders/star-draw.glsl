precision highp float;
in vec3 tint;
in float reach;
in vec3 lying;
out vec4 color;

#include tone

void main() {
  vec2 off = (gl_PointCoord * 2.0 - 1.0) * reach;
  off = vec2(off.x * lying.x + off.y * lying.y, (off.y * lying.x - off.x * lying.y) * lying.z);
  float away = dot(off, off);
  float glow = 1.0 + away / 6.8;
  float shown = exp(-away * 0.5) + 0.010 / (glow * sqrt(glow));
  if (lying.z > 1.0) shown = exp(-sqrt(away) * 1.7);
  color = vec4(toScreen(tint * shown * smoothstep(reach, reach - 0.6, sqrt(away) / lying.z)), 0.0);
}
