// Puts everything behind the stars together: sky, space and clouds.
precision highp float;

in vec2 uv;
out vec4 color;

#include sky
#include space
uniform vec2 lens;
uniform mat3 look;
uniform sampler2D clouds;
uniform sampler2D cloudsInFront;   // only those between the camera and the title
uniform vec2 cloudPixels;
uniform float open;        // 0 while the sky hides the stars, 1 when nothing does
uniform mat3 lookSpace;

#include title

// Scales the small cloud picture up with soft curves instead of straight lines.
vec4 soften(sampler2D picture, vec2 at, vec2 size) {
  at = at * size - 0.5;
  vec2 i = floor(at), f = at - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 pa = (i - 0.5 + w1 / a + 0.0) / size, pb = (i + 1.5 + w3 / b) / size;
  return (texture(picture, vec2(pa.x, pa.y)) * a.x + texture(picture, vec2(pb.x, pa.y)) * b.x) * a.y
       + (texture(picture, vec2(pa.x, pb.y)) * a.x + texture(picture, vec2(pb.x, pb.y)) * b.x) * b.y;
}

float grain(vec2 at) {
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 screen = vec3((uv * 2.0 - 1.0) * lens, 1.0);
  vec3 light = vec3(0.0);
#ifdef SKY
  if (open < 1.0) {
    vec3 ray = normalize(look * screen);
    light = sunset(ray);
    light += sunGlow * 6.0 * smoothstep(0.99978, 0.99990, dot(ray, sun)) * day;
  }
#endif
  if (open > 0.0) light = mix(light, space(normalize(lookSpace * screen)), open);
#ifdef SKY
  vec4 cloud = soften(clouds, uv, cloudPixels);
  light = light * cloud.a + cloud.rgb;
  if (titleShown > 0.0) {
    // Take the nearer clouds off, set the letters behind them, and put them back.
    vec4 near = soften(cloudsInFront, uv, cloudPixels);
    vec3 behind = max(light - near.rgb, 0.0) / max(near.a, 0.02);
    light = mix(light, withTitle(behind, uv * 2.0 - 1.0) * near.a + near.rgb, smoothstep(0.02, 0.06, near.a));
  }
#endif

  vec3 shown = 1.0 - exp(-light);
  shown = mix(shown * 12.92, 1.055 * pow(shown, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, shown));
  color = vec4(shown + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
