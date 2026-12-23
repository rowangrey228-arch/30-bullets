// The mist around the camera, up to where the clouds are firm again. It lies over the finished picture of the clouds.
// It is so even that a small picture and a few looks along the way are enough. They are at the same places in every
// frame, so nothing in the mist can flicker.
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 uv;
out vec4 mist;   // the light it sends, and how much of what is behind it still shows

#include sky
#include shape
#include colors

uniform mat3 look;          // right, up and forward
uniform vec2 lens;

const int LOOKS = 8;
const float SILVER = 0.62;     // how bright the mist is at the top of the deck,
const float FALLS = 1.66;      // and how quickly it gets darker on the way down

// Inside the deck the moonlight comes from everywhere. It fades evenly from the tops down to the underside
// and gets bluer, until only the last light of the sky is left. A soft glow tells where the moon is.
vec3 inTheMist(vec3 p, vec3 ray, float swells) {
  float sunk = max(TOP - 0.5 * (p.y + eye.y), 0.0);
  float ahead = dot(ray, normalize(moonPlace.xyz));
  float glow = 0.91 / pow(1.09 - 0.6 * ahead, 1.5) + exp(60.0 * (ahead - 1.0) - 5.0 * sunk);
  float down = smoothstep(0.0, 1.2, sunk);
  return bluer(mix(0.35, 0.90, down)) * SILVER * glow * exp(-FALLS * sunk) * mix(0.85, 1.15, swells) + dusk * down;
}

void main() {
  mist = vec4(0.0, 0.0, 0.0, 1.0);
  if (arriving() == 0.0) return;
  vec3 ray = normalize(look * vec3((uv * 2.0 - 1.0) * lens, 1.0));
  float before = 0.0;
  for (int i = 1; i <= LOOKS; i++) {
    float t = CLOSE * pow(float(i) / float(LOOKS), 1.5);   // close together at first, because there most of the mist is seen
    vec3 p = eye + ray * 0.5 * (before + t);
    float shows = exp(-THICKNESS * mistAt(p) * (t - before));
    mist.rgb += mist.a * (1.0 - shows) * inTheMist(p, ray, deckAt(p, 3.0).a);
    mist.a *= shows;
    before = t;
  }
  mist.a = nothingLeft(mist.a);
}
