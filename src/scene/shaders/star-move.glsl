// One step of the movement of every star. Each star hangs on a soft spring.
// The cursor shifts the point the spring pulls to, and the closer the cursor,
// the bigger the shift. The spring is solved exactly, so even a slow computer
// that skips frames never makes a star jump.
precision highp float;

#include home

uniform sampler2D before;      // how far each star is from home (xy), and its speed (zw)
uniform vec2 cursor;
uniform float push;
uniform float seconds;
out vec4 state;

const float REACH = 0.42;      // how close the cursor has to be, in half screen heights

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 now = texelFetch(before, at, 0);
  Home home = homeOf(texelFetch(homes, at, 0));

  vec2 away = home.screen - cursor;
  float distance_ = length(away);
  float close = max(1.0 - distance_ / REACH, 0.0);
  close *= close;
  vec2 pull = away / max(distance_, 0.001) * close * push * (0.03 + 0.26 * home.near);

  float stiff = mix(3.2, 7.0, smoothstep(0.0, 0.25, close * push));
  float calm = 0.62 * stiff;
  float swing = stiff * 0.7846;
  float fade = exp(-calm * seconds), c = cos(swing * seconds), s = sin(swing * seconds);
  vec2 off = now.xy - pull, speed = now.zw;
  state = vec4(
    pull + fade * (off * c + (speed + calm * off) / swing * s),
    fade * (speed * c - (calm * speed + stiff * stiff * off) / swing * s));
}
