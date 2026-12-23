// The moon in the night sky. `at` is a place on the screen, counted like `lens`, so that the moon stays
// a circle everywhere. Its picture is painted once at the start, by moon.js.
uniform vec2 moonAt;        // its middle
uniform float moonRadius;
uniform sampler2D moonPicture;
const float MOON_FILL = 0.97;   // how much of its picture the moon covers, the same number as in moon.js

vec3 withMoon(vec3 behind, vec2 at) {
  vec2 spot = (at - moonAt) / moonRadius * MOON_FILL * 0.5;
  vec2 across = dFdx(spot), down = dFdy(spot);
  if (dot(spot, spot) > 0.249) return behind;
  vec4 moon = textureGrad(moonPicture, spot + 0.5, across, down);
  // The air shines in front of it too, so its dark side looks like the sky around it. Only the stars are gone.
  return behind + moon.rgb * moon.rgb * 3.0;
}

// What the lens and thin mist make of its light, also in front of the clouds. It shines on the moon itself too,
// so that no ring shows at the edge. The air behind the clouds adds about as much, see sky.glsl.
vec3 moonGlare(vec2 at) {
  vec2 away = (at - moonAt) / moonRadius;
  return vec3(0.94, 0.98, 1.05) * 0.12 / max(dot(away, away), 1.0);
}
