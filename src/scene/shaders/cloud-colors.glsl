// What the clouds (clouds.glsl) and the mist around the camera (mist.glsl) have in common.
uniform vec3 sunlight;
uniform vec3 shadeHigh;

const float THICKNESS = 26.0;  // how quickly a cloud hides what is behind it, for each unit of the way

// The deeper moonlight gets into the clouds, the more it takes on the color of the shade.
vec3 bluer(float much) {
  return mix(sunlight, shadeHigh * (sunlight.g / shadeHigh.g), much);
}

// Where a ray stops, nothing is left to see. Even a hundredth of the moon would shine through as a ghost.
float nothingLeft(float shows) { return max(shows - 0.01, 0.0) / 0.99; }
