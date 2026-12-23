// What is behind the glass: the sky with moon and stars, and the clouds further away than the title.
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
#include moon
#include night-stars

void main() {
  vec2 screen = (uv * 2.0 - 1.0) * lens;
  vec3 ray = normalize(look * vec3(screen, 1.0));
  vec3 light = withMoon(skyAt(ray) + nightStars(ray), screen);
  vec3 glare = moonGlare(screen) * textureLod(clouds, moonAt / lens * 0.5 + 0.5, 0.0).a;
  color = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 at = uv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 / pixels;
    vec4 cloud = textureLod(clouds, at, 0.0);
    vec4 near = textureLod(cloudsInFront, at, 0.0);
    vec3 all = light * cloud.a + cloud.rgb + glare;
    color += vec4(max(all - near.rgb, 0.0) + all * 0.03, near.a + 0.03) * 0.25;
  }
}
