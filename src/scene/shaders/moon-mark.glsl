// One crater or one patch of bright dust: a square on the picture that is large enough to hold it.
precision highp float;

uniform float fill;    // how much of the picture the moon covers

in vec3 position;      // the corner of a square, from -1 to 1
in vec4 place;         // the middle on a ball of radius 1, and its size
in vec4 looks;

out vec2 at;
flat out vec4 middle;
flat out vec4 kind;

void main() {
  at = place.xy + position.xy * place.w * REACH;
  middle = place;
  kind = looks;
  gl_Position = vec4(at * fill, 0.0, 1.0);
}
