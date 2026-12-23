// The light of the letters on the glass behind them, drawn once, because they never move against each other.
// Blue = how strong it is, red and green = how much more of it comes from one side than from the other.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 lens;
uniform mat3 look;
uniform vec2 glassAt;
uniform vec2 glassHalf;

#include sky
#include title

const float REACH = 2.2;      // from how far away the letters still light the glass, in letter heights
const int SPOTS = 280;

void main() {
  vec2 p = glassAt + (uv * 2.0 - 1.0) * glassHalf;
  vec3 light = vec3(0.0);
  for (int i = 0; i < SPOTS; i++) {
    float turn = float(i) * 2.39996323;
    float far = REACH * (float(i) + 0.5) / float(SPOTS);
    vec2 toward = vec2(cos(turn), sin(turn));
    float soft = 0.02 + 0.10 * far;
    float letter = clamp(0.5 + letterAt(p + toward * far).g / (2.0 * soft), 0.0, 1.0);
    // Most of it comes from right behind the letters, some from the glow around them.
    float near = 0.09 * far / pow(far * far + 0.0081, 1.5), wide = 0.35 * far / pow(far * far + 0.1225, 1.5);
    light += letter * (0.65 * near + 0.35 * wide) * vec3(toward, 1.0);
  }
  color = vec4(light * REACH / float(SPOTS), 1.0);
}
