// What is behind the glass: the sky with the moon, and the clouds further away than the title. It is blurred
// afterwards, so it is drawn very small and without the stars.
// Alpha says how much of it the nearer clouds leave in view, and the color is already multiplied by it, so that
// nearer clouds don't smear into the blurred pictures.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 lens;
uniform mat3 look;
uniform sampler2D clouds;
uniform sampler2D cloudsInFront;

#include sky
#include moon

void main() {
  vec2 screen = (uv * 2.0 - 1.0) * lens, pixel = vec2(dFdx(uv.x), dFdy(uv.y));
  vec3 light = withMoon(skyAt(normalize(look * vec3(screen, 1.0))), screen, 0.0);
  vec3 glare = moonGlare(screen) * textureLod(clouds, moonAt / lens * 0.5 + 0.5, 0.0).a;
  color = vec4(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 at = uv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 * pixel;
    vec4 cloud = textureLod(clouds, at, 0.0);
    vec4 near = textureLod(cloudsInFront, at, 0.0);
    vec3 all = light * cloud.a + cloud.rgb + glare;
    // Only where nearer clouds hide everything do they show themselves.
    color += vec4(max(all - near.rgb, 0.0) + all * 0.03, near.a + 0.03) * 0.25;
  }
}
