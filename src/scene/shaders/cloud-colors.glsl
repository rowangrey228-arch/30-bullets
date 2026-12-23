// What the clouds (clouds.glsl) and the mist around the camera (mist.glsl) have in common.
uniform vec3 sunlight;
uniform vec3 shadeHigh;

const float THICKNESS = 26.0;  // how quickly a cloud hides what is behind it, for each unit of the way

// The less light is left, the more often the cloud has scattered it, and the bluer it is:
// silver where it's bright, and the color of the shade where it's dark. 1 is as bright as the moonlight itself.
// `always` is how much of the blue stays in the brightest light.
vec3 tinted(float light, float always) {
  return light * mix(sunlight, shadeHigh * (sunlight.g / shadeHigh.g), mix(1.2 * exp(-1.8 * light), 1.0, always));
}

// Large soft patches in which clouds and mist are a little lighter or darker.
float swellsAt(vec3 p) {
  vec2 at = p.xz + drift;
  return mix(0.4, 1.6, textureLod(map, vec2(0.8 * at.x + 0.6 * at.y, 0.8 * at.y - 0.6 * at.x) / (SEA * 2.0), 3.0).a);
}

// Where a ray stops, nothing is left to see. Even a hundredth of the moon would shine through as a ghost.
float nothingLeft(float shows) { return max(shows - 0.01, 0.0) / 0.99; }

// Some graphics cards make "not a number" out of a tiny mistake, and the blending would spread it over the whole
// picture. Such a number fails every comparison. So this asks whether a color is right, not whether it's wrong.
vec4 soundOr(vec4 color, vec4 instead) { return dot(abs(color), vec4(1.0)) < 1e6 ? color : instead; }
