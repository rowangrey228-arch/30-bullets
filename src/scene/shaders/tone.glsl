// Turns light, which can be any amount, into a color of the screen, the way film does.
// The other way round is `lightFor` in colors.js.
vec3 toScreen(vec3 light) {
  vec3 shown = 1.0 - exp(-light);
  return mix(shown * 12.92, 1.055 * pow(shown, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, shown));
}
