precision highp float;
precision highp int;

#include home

uniform sampler2D looks;       // color and size
uniform sampler2D moved;
uniform sampler2D clouds;
uniform bool cloudy;           // whether any clouds can hide a star
uniform float open;
uniform float count;
uniform float pixel;           // how many device pixels a half screen height has
uniform float time;
out vec3 tint;
out float soft;

void main() {
  int width = textureSize(homes, 0).x;
  ivec2 at = ivec2(gl_VertexID % width, gl_VertexID / width);
  vec4 star = texelFetch(homes, at, 0);
  vec4 look = texelFetch(looks, at, 0);
  Home home = homeOf(star);
  vec2 spot = home.screen + texelFetch(moved, at, 0).xy;
  vec2 screen = vec2(spot.x * lens.y / lens.x, spot.y);

  // Bigger when closer. A star smaller than a pixel gets fainter instead.
  float size = look.a * (star.w > 0.5 ? 1.0 : 3.2 / home.depth) * pixel * 0.0042;
  float shown = home.shown * open * smoothstep(0.0, 1.0, (count - float(gl_VertexID)) / 400.0);
  float least = 1.5;
  shown *= min(1.0, (size * size) / (least * least));
  if (cloudy) shown *= textureLod(clouds, screen * 0.5 + 0.5, 0.0).a;
  shown *= 0.86 + 0.14 * sin(time * (0.6 + look.a * 1.3) + float(gl_VertexID) * 2.4);
  tint = look.rgb * shown;
  soft = smoothstep(3.0, 9.0, size);
  gl_PointSize = max(size, least) * 2.0 + 1.0;
  gl_Position = shown < 0.004 || home.depth < 0.05 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(screen, 0.0, 1.0);
}
