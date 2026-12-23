// Turns light, which can be any amount, into a color of the screen, the way a good camera does: dark
// parts stay dark, the middle has clear contrast, and white fades out softly, so that clouds keep their shape.
// Light of 1 shows as a clear white, 0.18 as a middle grey, and only 8 as the whitest white of the screen.
// The other way round is `lightFor` in colors.js.
vec3 toScreen(vec3 light) {
  light = max(light, 0.0);
  vec3 shown = light * (light + 0.180) / (light * (light + 0.142) + 0.304);
  return mix(shown * 12.92, 1.055 * pow(shown, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, shown));
}
