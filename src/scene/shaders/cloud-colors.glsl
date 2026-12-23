// What the clouds (clouds.glsl) and the mist around the camera (mist.glsl) have in common.
uniform vec3 sunlight;
uniform vec3 shadeHigh;

const float THICKNESS = 26.0;  // how quickly a cloud hides what is behind it, for each unit of the way

// The less light is left, the more often the cloud has scattered it, and the bluer it is:
// silver where it's bright, and the color of the shade where it's dark. 1 is as bright as the moonlight itself.
vec3 tinted(float light) {
  return light * mix(sunlight, shadeHigh * (sunlight.g / shadeHigh.g), 1.2 * exp(-1.8 * light));
}

// Where a ray stops, nothing is left to see. Even a hundredth of the moon would shine through as a ghost.
float nothingLeft(float shows) { return max(shows - 0.01, 0.0) / 0.99; }
