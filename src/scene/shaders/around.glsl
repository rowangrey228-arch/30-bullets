// What is usual around every ray: the average of its neighbors and how much they
// differ. smooth.glsl uses it to tell what is real and what is only grain or a trail.
precision highp float;

layout(location = 0) out vec4 usual;
layout(location = 1) out vec4 spread;   // of the brightness, of what shows through, and 1 / distance

uniform sampler2D rays;
uniform sampler2D distances;

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), last = textureSize(rays, 0) - 1;
  vec4 sum = vec4(0.0);
  vec2 squares = vec2(0.0), near = vec2(0.0, 1e-6);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 spot = clamp(at + ivec2(x, y), ivec2(0), last);
    // The closer a neighbor, the more it counts. Otherwise square blocks would show.
    float share = (x == 0 ? 0.5 : 0.25) * (y == 0 ? 0.5 : 0.25);
    vec4 ray = texelFetch(rays, spot, 0);
    vec2 two = vec2(dot(ray.rgb, vec3(0.25, 0.5, 0.25)), ray.a);
    sum += ray * share;
    squares += two * two * share;
    // Where near and far clouds meet, the near ones set the pace: they move more.
    float closeness = 1.0 / texelFetch(distances, spot, 0).r;
    float counts = (1.0 - ray.a) * closeness * closeness * share;
    near += vec2(closeness, 1.0) * counts;
  }
  usual = sum;
  vec2 average = vec2(dot(usual.rgb, vec3(0.25, 0.5, 0.25)), usual.a);
  spread = vec4(sqrt(max(squares - average * average, 0.0)), near.x / near.y, 1.0);
}
