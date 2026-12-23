// Puts every drop, and every spot that a drop has wiped clear, in its place on the panel.
in vec3 position;
in vec4 drop;           // x, y, radius, and how much fog it wipes away (0 = it is a drop)
in vec4 form;           // see glass-water.js

out vec2 at;            // from the middle of the drop, in radiuses
flat out float wipes;
flat out float pixels;  // in one radius
flat out vec4 shape;

uniform vec2 glassHalf;
uniform float glassFine;

void main() {
  at = position.xy * 1.45;
  wipes = drop.w;
  pixels = drop.z * glassFine;
  shape = form;
  gl_Position = vec4((drop.xy + at * drop.z) / glassHalf, 0.0, 1.0);
}
