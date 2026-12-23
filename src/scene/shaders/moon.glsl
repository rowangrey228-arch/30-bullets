// The moon in the night sky. `at` is a place on the screen, counted like `lens`, so that the moon stays
// a circle everywhere. This is a plain disc for now.
uniform vec2 moonAt;        // its middle
uniform float moonRadius;

vec3 withMoon(vec3 behind, vec2 at) {
  float away = distance(at, moonAt) / moonRadius;
  float edge = fwidth(away);
  return mix(behind, vec3(1.30, 1.24, 1.14), smoothstep(1.0 + edge, 1.0 - edge, away));
}

// What the lens and thin mist make of its light, also in front of the clouds.
vec3 moonGlare(vec2 at) {
  float away = distance(at, moonAt) / moonRadius;
  return vec3(0.72, 0.84, 1.0) * (0.16 / (1.0 + away * away * 1.6) - 0.004);
}
