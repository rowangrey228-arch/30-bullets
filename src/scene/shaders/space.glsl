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

// A galaxy is very far away, so its near side hardly looks bigger than its far
// side. It is seen as if from this many times as far, through a longer lens.
const float TELESCOPE = 3.0;
const float MIDDLE_ = 0.84;     // the picture of the disc has more room for the middle than for the edge
const float SQUEEZE_ = 0.44;

vec3 space(vec3 ray) {
  vec3 light = emptySpace;

  vec3 side = galaxyTurn[0], up = galaxyTurn[1], facing = galaxyTurn[2];
  vec3 from = -galaxyAt * TELESCOPE / galaxySize;                 // the far eye, seen from the galaxy, in sizes of the galaxy
  vec3 seen = (ray * (galaxyAt.z / ray.z) - galaxyAt) / galaxySize;
  ray = normalize(seen - from);

  // Where the ray meets the flat disc.
  float slope = dot(ray, facing);
  float t = -dot(from, facing) / slope;
  vec3 hit = from + ray * t;
  vec2 at = vec2(dot(hit, side), dot(hit, up));
  vec4 plate = texture(disc, at / (MIDDLE_ + SQUEEZE_ * length(at)) * 0.5 + 0.5);
  float onPlate = step(0.0, t);
  vec3 plateLight = plate.rgb * plate.rgb * 3.0 * onPlate;
  float dust = plate.a * 3.4 * onPlate;

  // The middle is a flattened ball of old stars. Half of it lies in front of
  // the disc and half behind, where the dust can hide it.
  float squash = 1.0 / 0.66 - 1.0;
  vec3 c = from + facing * dot(from, facing) * squash;
  vec3 d = ray + facing * slope * squash;
  float len = length(d); d /= len;
  float nearest = -dot(c, d);
  float off = max(dot(c, c) - nearest * nearest, 0.0);
  float beyond = t * len - nearest;
  float front = 0.5 + 0.5 * beyond / sqrt(beyond * beyond + off + 0.0012);
  float away = sqrt(off);
  vec3 ball = core * (2.6 * exp(-away / 0.012) + 2.3 * exp(-away / 0.085));

  vec3 passes = exp(-dust * vec3(0.70, 1.0, 1.45));
  light += plateLight + ball * mix(passes, vec3(1.0), front);
  return light;
}
