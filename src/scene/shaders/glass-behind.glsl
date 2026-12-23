// What is behind the glass: the sky, and the clouds further away than the title.
// Alpha says how much of it the nearer clouds leave in view, and the color is already
// multiplied by it, so that nearer clouds don't smear into the blurred copies. Only where
// they hide everything do they show themselves: a drop or an edge may reflect them.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 lens;
uniform mat3 look;
uniform sampler2D clouds;
uniform sampler2D cloudsInFront;
uniform vec2 pixels;              // the size of this picture

#include sky

void main() {
  vec3 light = skyAt(normalize(look * vec3((uv * 2.0 - 1.0) * lens, 1.0)));
  color = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 at = uv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 / pixels;
    vec4 cloud = textureLod(clouds, at, 0.0);
    vec4 near = textureLod(cloudsInFront, at, 0.0);
    vec3 all = light * cloud.a + cloud.rgb;
    color += vec4(max(all - near.rgb, 0.0) + all * 0.03, near.a + 0.03) * 0.25;
  }
}
