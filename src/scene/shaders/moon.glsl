// The moon in the night sky. `at` is a place on the screen, counted like `lens`, so that the moon stays
// a circle everywhere. Its picture is painted once at the start, by moon.js.
uniform vec2 moonAt;        // its middle
uniform float moonRadius;
uniform sampler2D moonPicture;
const float MOON_FILL = 0.97;   // how much of its picture the moon covers, the same number as in moon-marks.js

// At night the sun is far below the horizon, so the bright side of a low moon points down to the side.
// That's why it hangs turned by this angle: the cosine and the sine of 30 degrees.
const vec2 MOON_TURN = vec2(0.8660, 0.5);

vec3 withMoon(vec3 behind, vec2 at) {
  vec2 away = (at - moonAt) / moonRadius;
  vec2 spot = vec2(dot(away, vec2(MOON_TURN.x, -MOON_TURN.y)), dot(away, MOON_TURN.yx)) * MOON_FILL * 0.5;
  vec2 across = dFdx(spot), down = dFdy(spot);
  if (dot(spot, spot) > 0.249) return behind;
  vec4 moon = textureGrad(moonPicture, spot + 0.5, across, down);
  vec3 light = moon.rgb * moon.rgb * 3.0;
  // Just above the horizon the air is thicker: it takes some of the light away, and most of the blue.
  light *= mix(vec3(1.0), vec3(0.86, 0.80, 0.70), smoothstep(0.1, -1.0, away.y));
  // The air shines in front of it too, so its dark side looks like the sky around it.
  return behind + light;
}

// What the lens and thin mist make of its light, also in front of the clouds: measured in real photos, it gets
// four times weaker at twice the distance. It shines on the moon itself too, so that no ring shows at the edge.
vec3 moonGlare(vec2 at) {
  vec2 away = (at - moonAt) / moonRadius;
  return vec3(0.94, 0.98, 1.05) * 0.19 / max(dot(away, away), 1.0);
}
