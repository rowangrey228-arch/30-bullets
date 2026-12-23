// Deep space: the galaxy, tilted like a plate, with its round glowing middle.
uniform sampler2D disc;
uniform vec3 galaxyAt;      // where its middle is, seen from the camera
uniform mat3 galaxyTurn;    // its two sides and the direction it faces
uniform float galaxySize;
uniform vec3 core;
uniform vec3 coreEdge;
uniform vec3 emptySpace;
uniform vec3 nebulaWarm;
uniform vec3 nebulaCool;

vec3 space(vec3 ray) {
  vec3 light = emptySpace;

  // Where the ray meets the flat disc.
  vec3 side = galaxyTurn[0], up = galaxyTurn[1], facing = galaxyTurn[2];
  float slope = dot(ray, facing);
  float t = dot(galaxyAt, facing) / slope;
  vec3 hit = (ray * t - galaxyAt) / galaxySize;
  vec2 at = vec2(dot(hit, side), dot(hit, up));
  vec4 plate = texture(disc, at * 0.5 + 0.5);
  float onPlate = step(0.0, t) * smoothstep(1.0, 0.9, length(at));
  vec3 plateLight = plate.rgb * plate.rgb * 3.0 * onPlate;
  float dust = plate.a * 2.8 * onPlate;

  // The middle is a flattened ball of old stars. Half of it lies in front of
  // the disc and half behind, where the dust can hide it.
  float squash = 1.0 / 0.72 - 1.0;
  vec3 c = galaxyAt / galaxySize; c += facing * dot(c, facing) * squash;
  vec3 r = ray + facing * slope * squash;
  float len = length(r); r /= len;
  float nearest = dot(c, r);
  float off = dot(c, c) - nearest * nearest;
  float front = smoothstep(-0.09, 0.09, t / galaxySize * len - nearest);
  vec3 ball = core * (0.9 * exp(-off / 0.0011) + 0.55 * exp(-off / 0.006))
            + coreEdge * (0.30 * exp(-off / 0.026) + 0.075 * exp(-off / 0.12));

  vec3 passes = exp(-dust * vec3(0.72, 1.0, 1.35));
  light += (ball * (1.0 - front) + plateLight) * mix(vec3(1.0), passes, 0.92) + ball * front;
  return light;
}
