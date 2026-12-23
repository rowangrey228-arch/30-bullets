// Every star is a point of light. As in a photo, all of them have the same small
// image. Brighter ones only look bigger because their light spills over.
precision highp float;
precision highp int;

#include home

uniform sampler2D looks;       // color, and how much light it gives
uniform sampler2D moved;
uniform sampler2D disc;
uniform sampler2D clouds;
uniform bool cloudy;           // whether any clouds can hide a star
uniform float open;
uniform float count;
uniform float pixel;           // how many device pixels a half screen height has
uniform float time;
out vec3 tint;
out float reach;               // from the middle to the edge of the point, in sizes of a star's image
out vec3 lying;                // for other galaxies: which way they lie, and how flat they look

const float FAINTEST = 0.0009;
const float GLOW = 0.010;      // the soft light around a star, compared to its middle

void main() {
  int width = textureSize(homes, 0).x;
  ivec2 at = ivec2(gl_VertexID % width, gl_VertexID / width);
  vec4 star = texelFetch(homes, at, 0);
  vec4 look = texelFetch(looks, at, 0);
  Home home = homeOf(star);
  vec2 spot = home.screen + texelFetch(moved, at, 0).xy;
  vec2 screen = vec2(spot.x * lens.y / lens.x, spot.y);

  float light = exp2(look.a * 8.0 - 6.0) * home.shown * smoothstep(0.0, 1.0, (count - float(gl_VertexID)) / 400.0);
  float image = max(pixel * 0.00150, 0.62);
  lying = vec3(1.0, 0.0, 1.0);
  if (star.w > 1.5) {
    float angle = star.z * 40.0;
    lying = vec3(cos(angle), sin(angle), 1.0 + 2.2 * fract(star.z * 7.0));
    image *= 2.4;
  } else if (star.w > 0.5) {
    // Clusters shine where the arms are painted.
    float r = length(star.xy);
    vec3 plate = textureLod(disc, star.xy / (0.84 + 0.44 * r) * 0.5 + 0.5, 3.0).rgb;
    light *= smoothstep(0.03, 0.30, plate.b * plate.b * 3.0 * exp(r / 0.40)) * smoothstep(0.12, 0.42, r);
  } else {
    light *= 14.0 / (home.depth * home.depth);
  }

  // While the sky is still bright, only the brightest stars can be seen.
  light *= open * open;
  if (cloudy) light *= textureLod(clouds, screen * 0.5 + 0.5, 0.0).a;
  light *= 0.95 + 0.05 * sin(time * (0.6 + look.a * 1.3) + float(gl_VertexID) * 2.4);
  tint = look.rgb * light;

  float over = max(light / FAINTEST, 1.0);
  reach = max(sqrt(2.0 * log(over)), 2.6 * sqrt(max(pow(GLOW * over, 0.6667) - 1.0, 0.0))) + 0.5 / image;
  gl_PointSize = 2.0 * reach * image;
  gl_Position = light < FAINTEST || home.depth < 0.05 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(screen, 0.0, 1.0);
}
