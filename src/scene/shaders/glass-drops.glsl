// One drop of water, or one spot of clear glass. Red and green = which way its surface
// leans, blue = water, alpha = how much of the fog there it takes away.
precision highp float;

in vec2 at;
flat in float wipes;
flat in float pixels;
flat in vec4 shape;
out vec4 color;

const float STEEP = 0.93;    // how upright the surface is at the rim: 1 = a right angle

void main() {
  float far = length(at);
  if (wipes > 0.0) {
    color = vec4(0.5, 0.5, 0.0, wipes * smoothstep(1.0, 0.5, far));
    return;
  }
  // The outline: a circle that is a little longer one way, and a little three-cornered with the tip on top.
  vec2 side = at / max(far, 0.0001);
  vec2 twice = vec2(side.x * side.x - side.y * side.y, 2.0 * side.x * side.y);
  vec2 lies = vec2(cos(2.0 * shape.y), sin(2.0 * shape.y));
  float outline = 1.0 + shape.x * dot(twice, lies) + shape.z * (3.0 - 4.0 * side.y * side.y) * side.y;
  float turns = -2.0 * shape.x * (twice.y * lies.x - twice.x * lies.y) + 3.0 * shape.z * (4.0 * side.x * side.x - 3.0) * side.x;
  float out_ = far / outline;

  vec2 lean = normalize(side - vec2(-side.y, side.x) * turns / outline) * STEEP * pow(out_, 1.2);
  // Its weight pulls the water down, so the thickest part is below the middle.
  lean.y += shape.w * max(1.0 - out_ * out_, 0.0);
  lean *= min(1.0, 0.96 / max(length(lean), 0.0001));
  color = vec4(lean * 0.5 + 0.5, 1.0, clamp(0.5 + (1.0 - out_) * outline * pixels, 0.0, 1.0));
}
