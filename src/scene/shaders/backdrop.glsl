// Puts everything behind the stars together: sky, space, clouds, glass and title.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 lens;
uniform mat3 look;
uniform mat3 lookSpace;
uniform float open;                // 0 while the sky hides the stars, 1 when nothing does

#include space
#include tone
#ifdef SKY
uniform sampler2D clouds;
uniform sampler2D cloudsInFront;   // only those between the camera and the title
uniform vec2 cloudPixels;
uniform sampler2D mist;           // around the camera, in front of everything
#include sky
#include moon
#include night-stars
#include soften
#include title
#include glass
#endif

float grain(vec2 at) {
  return fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec3 screen = vec3((uv * 2.0 - 1.0) * lens, 1.0);
  vec3 light = vec3(0.0);
  float opened = open;
#ifdef SKY
  vec3 ray = normalize(look * screen);
  opened = openAt(ray, open);
  light = skyAt(ray);
  // On the way down the moon fades behind mist. It and the stars around it are gone before space opens.
  float hidden = 1.0 - smoothstep(0.0, 0.75, day);
  if (day > 0.0) light = mix(light, withMoon(light + nightStars(ray), screen.xy, hidden), day);
#endif
  if (opened > 0.0) light = mix(light, space(normalize(lookSpace * screen)), opened);
#ifdef SKY
  vec4 cloud = soften(clouds, uv, cloudPixels);
  vec4 around = textureLod(mist, uv, 0.0);
  light = (light * cloud.a + cloud.rgb) * around.a + around.rgb;
  // Clouds and mist in front of the moon also take away its glare.
  vec2 moon = moonAt / lens * 0.5 + 0.5;
  light += moonGlare(screen.xy) * soften(clouds, moon, cloudPixels).a * textureLod(mist, moon, 0.0).a * day;
  if (titleShown > 0.0) {
    // Take the nearer clouds off, set the glass and the letters behind them, and put them back.
    vec4 near = soften(cloudsInFront, uv, cloudPixels);
    vec3 behind = max(light - near.rgb, 0.0) / max(near.a, 0.02);
    vec2 spot = uv * 2.0 - 1.0;
    light = mix(light, withTitle(withGlass(behind, spot), spot) * near.a + near.rgb, smoothstep(0.02, 0.06, near.a));
  }
#endif
  color = vec4(toScreen(light) + (grain(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}
