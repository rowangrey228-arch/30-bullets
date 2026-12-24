// The moon in the night sky. `at` is a place on the screen, counted like `lens`, so that the moon stays
// a circle everywhere. Its picture is painted once at the start, by moon.js.
uniform vec2 moonAt;        // its middle
uniform float moonRadius;
uniform sampler2D moonPicture;
const float MOON_FILL = 0.97;   // how much of its picture the moon covers, the same number as in moon-marks.js
const float MOON_LIT = 0.766;   // how far the light reaches over the middle to the dark side, see SUN in moon.js

// Turns a place on the screen into one on the moon: 1 is its edge, x points to its bright side, y to its north.
// At night the sun is far below the horizon, so the bright side of a low moon points down, here by 30 degrees.
vec2 onMoon(vec2 at) {
  vec2 away = (at - moonAt) / moonRadius;
  return vec2(0.866 * away.x - 0.5 * away.y, 0.5 * away.x + 0.866 * away.y);
}

// `mist` is how much thin cloud hides it: at 0 none, and the closer to 1, the more only a soft light is left of it.
vec3 withMoon(vec3 behind, vec2 at, float mist) {
  vec2 spot = onMoon(at) * MOON_FILL * 0.5;
  vec2 across = dFdx(spot) * (1.0 + 90.0 * mist), down = dFdy(spot) * (1.0 + 90.0 * mist);
  if (dot(spot, spot) > 0.249) return behind;
  vec4 moon = textureGrad(moonPicture, spot + 0.5, across, down);
  vec3 light = moon.rgb * moon.rgb * 3.0;
  // Just above the horizon the air is thicker: it takes some of the light away, and most of the blue.
  light *= mix(vec3(0.86, 0.80, 0.70), vec3(1.0), smoothstep(-1.0, 0.1, (at.y - moonAt.y) / moonRadius));
  light *= 1.0 - smoothstep(0.999 - 0.9 * mist, 1.0, 2.0 * length(spot));
  // The air shines in front of it too, so its dark side looks like the sky around it.
  return behind + light;
}

// What the lens and thin mist make of its light, also in front of the clouds: measured in real photos, it gets
// four times weaker at twice the distance. It shines on the moon itself too, so that no ring shows at the edge.
vec3 moonGlare(vec2 at) {
  vec2 away = onMoon(at);
  // It begins where the light ends, so on the dark side it begins a little closer to the middle.
  if (away.x < 0.0) away.x /= mix(MOON_LIT, 1.0, smoothstep(1.0, 3.0, length(away)));
  return vec3(0.94, 0.98, 1.05) * 0.19 / max(dot(away, away), 1.0);
}
