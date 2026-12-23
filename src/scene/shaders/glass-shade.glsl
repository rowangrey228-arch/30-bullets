// What the letters do to the light on the glass, drawn once, because they never move against each other.
// Red = how much sun gets past them, green = how much light from the sky.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 lens;
uniform mat3 look;
uniform vec2 glassAt;
uniform vec2 glassHalf;

#include sky
#include title

const float GAP = 0.045;

void main() {
  vec2 p = glassAt + (uv * 2.0 - 1.0) * glassHalf;
  // On its way to the sun, a line from the glass passes the letters between their back and their front.
  float nearest = -1.0;
  for (int i = 0; i < 24; i++) {
    float away = GAP + DEEP * float(i) / 23.0;
    float soft = 0.012 + 0.13 * away;
    nearest = max(nearest, letterAt(p + sun.xy / sun.z * away).g / soft);
  }
  float open = 1.0 - smoothstep(-1.0, 1.0, nearest);
  float close = exp(min(letterAt(p).g, 0.0) / 0.07);
  color = vec4(open, 1.0 - 0.45 * close, 0.0, 1.0);
}
