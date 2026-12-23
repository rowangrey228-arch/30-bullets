// The light in the clouds. For every pixel a ray walks through the cloud layer
// and collects light on the way. Where the clouds are is said by cloud-shape.glsl,
// and how much light reaches each place was worked out ahead by cloud-light.glsl.
precision highp float;
precision highp int;
precision highp sampler3D;

in vec2 uv;
layout(location = 0) out vec4 light;     // color of the clouds, and how much of what is behind them shows
layout(location = 1) out vec4 front;     // the same, but only what floats in front of the title
layout(location = 2) out vec4 distance_; // how far away they are

#include sky
#include shape

uniform mat3 look;          // right, up and forward
uniform vec2 lens;
uniform vec2 pixels;
uniform vec2 nudge;         // moves the rays by less than a pixel, differently every frame
uniform vec2 finest;        // size of a finished pixel at distance 1, and what movement adds to it
uniform sampler2D grains;   // an even grain without any order, see grain.js
uniform float turn;         // from 0 to 1, new in every frame, so the grain differs every frame
uniform int steps;          // how many steps a ray may take
uniform vec3 sunlight;
uniform vec3 shadeHigh;
uniform vec3 shadeLow;
uniform vec3 titleAt;       // where the title stands
uniform vec3 haze;
uniform sampler3D lit;      // the light in the clouds, see cloud-light.glsl
uniform vec4 block;

const float THICKNESS = 26.0;  // how quickly a cloud hides what is behind it, for each unit of the way
const float SOFT = 2.5;        // the same for soft light, and how the block of light is spread: both as in cloud-light.glsl
const float NEARNESS = 3.0;
// Moonlight on its way through a cloud, scattered once, a few times and many times:
const vec3 STOPS = vec3(26.0, 9.0, 2.5);     // how quickly the cloud stops it,
const vec3 KEEPS = vec3(0.40, 0.30, 0.20);   // how much it keeps its direction (0 = not at all, 1 = fully),
const vec3 COUNTS = vec3(0.27, 0.19, 0.06);  // and how much of it there is
const float SKYLIGHT = 0.36;   // how much of the sky's light the clouds catch
const float FOLDS = 0.15;      // how much light is left in the folds between the billows,
const float TOPS = 1.25;       // and how much falls on top of them
const float SILVER = 0.62;     // how bright the mist is at the top of the deck,
const float FALLS = 1.66;      // and how quickly it gets darker on the way down
const vec2 HAZE_REACH = vec2(0.02, 0.25);   // how thick the air is above the deck, and below it
const int LOOKS = 8;           // so many looks a ray takes at the mist around the camera
const float FARTHEST = 70.0;
const float SHORTEST = 0.080;  // the first step of a ray
const float LONGER = 0.038;    // how much longer the steps get on the way
const float ON_THE_WAY = 0.85; // the part of its steps that a ray may use to get through the air. The rest is for clouds.
const float THIN = 0.10;       // anything thinner is mist, and has no edge that a ray would have to look for

// Where a ray stops, nothing is left to see. Even a hundredth of the moon would shine through as a ghost.
float nothingLeft(float shows) { return max(shows - 0.01, 0.0) / 0.99; }

vec3 inBlock(vec3 p) {
  float away = max(block.x - p.z, 0.0);
  return vec3(0.5 + 0.5 * p.x / (block.y * away + block.z), (p.y - FLOOR) / (ROOF - FLOOR), log(1.0 + away / NEARNESS) * block.w);
}

// Moves the steps of every ray. In a regular pattern, what is left of it would look like dots and stripes.
float grain(vec2 at) {
  return fract(texelFetch(grains, ivec2(at) % textureSize(grains, 0), 0).r + turn);
}

// How much cloud lies between a point and the moon, close to the point. The block knows the rest.
// Three looks are enough, because they move in every frame. If they stood still, every edge would throw three shadows.
float j;
float closeBy(vec3 p, float reach, float blur) {
  return reach * (0.14 * cloudAt(p + sun * reach * 0.14 * j, blur, 2)
                + 0.30 * cloudAt(p + sun * reach * (0.14 + 0.30 * j), blur + 0.5, 2)
                + 0.56 * cloudAt(p + sun * reach * (0.44 + 0.56 * j), blur + 1.0, 1));
}

// How much of the moonlight a cloud sends on to the camera. It throws most of it forward,
// so the clouds near the moon are bright and those far away from it are dark.
vec3 towardsCamera(vec3 ray) {
  float off = acos(clamp(dot(ray, normalize(moonPlace.xyz)), -1.0, 1.0));
  vec3 k = 1.0 + KEEPS * KEEPS - 2.0 * KEEPS * cos(max(off - 0.6 * moonPlace.w, 0.0));
  return COUNTS * (1.0 - KEEPS * KEEPS) / (k * sqrt(k));
}

// Air in front of the clouds: bluish close by, the color of the horizon far away.
// Below the deck it's thicker, so that the underside melts into the darkness without a border.
vec3 throughAir(vec3 color, float hidden, float reach, vec3 ray) {
  float air = mix(HAZE_REACH.y, HAZE_REACH.x, smoothstep(UNDERSIDE, UNDERSIDE + 0.5, eye.y));
  float faded = 1.0 - exp(-pow(reach * air, 1.4));
  vec3 far = skyAt(normalize(vec3(ray.x, max(ray.y, 0.012), ray.z)));
  return mix(color, mix(haze, far, smoothstep(0.0, 0.7, faded)) * hidden, faded);
}

// The deeper moonlight gets into the clouds, the more it takes on the color of the shade.
vec3 bluer(float much) {
  return mix(sunlight, shadeHigh * (sunlight.g / shadeHigh.g), much);
}

// Inside the deck the moonlight comes from everywhere. It fades evenly from the tops down to the underside
// and gets bluer, until only the last light of the sky is left. A soft glow tells where the moon is.
vec3 inTheMist(vec3 p, vec3 ray, float swells) {
  float sunk = max(TOP - 0.5 * (p.y + eye.y), 0.0);
  float ahead = dot(ray, normalize(moonPlace.xyz));
  float glow = 0.91 / pow(1.09 - 0.6 * ahead, 1.5) + exp(60.0 * (ahead - 1.0) - 5.0 * sunk);
  float down = smoothstep(0.0, 1.2, sunk);
  return bluer(mix(0.35, 0.90, down)) * SILVER * glow * exp(-FALLS * sunk) * mix(0.85, 1.15, swells) + dusk * down;
}

// The light that a bit of cloud at this place sends to the camera. `open` is 0 in a fold between the billows, and 1 on top of one.
vec3 lightAt(vec3 p, vec3 ray, float t, float blur, vec3 onward, float open) {
  float reach = 0.22 + t * 0.03;
  float through = textureLod(lit, inBlock(p + sun * reach), 0.0).b;
  // In deep shade nothing is left to look for. Leaving out the last little bit everywhere hides where that begins.
  vec3 straight = max(onward * pow(vec3(through), STOPS / SOFT) - 0.004, 0.0);
  if (straight.x + straight.y + straight.z > 0.0) straight *= exp(-STOPS * closeBy(p, reach, blur));
  float sky = textureLod(lit, inBlock(p + ray * 0.25), 0.0).g;
  float swells = deckAt(p, 3.0).a;
  vec3 here = sunlight * (straight.x + straight.y) + bluer(0.4) * straight.z + SKYLIGHT * mix(shadeLow, shadeHigh, sky * sky);
  return here * mix(FOLDS, TOPS, open) * mix(0.8, 1.2, swells);
}

// The mist around the camera, up to where the clouds are firm again: the light it sends, and how much of what is
// behind it still shows. It is so even that a few looks are enough. They are at the same places in every frame
// and for every pixel, so nothing in the mist can flicker.
vec4 mistAround(vec3 ray) {
  vec4 mist = vec4(0.0, 0.0, 0.0, 1.0);
  if (arriving() == 0.0) return mist;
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
  return mist;
}

// The steps of a ray get longer with the distance. `n` counts them, also in parts.
float distanceAfter(float n) { return (exp(n * LONGER) - 1.0) * SHORTEST / LONGER; }
float stepsUntil(float t) { return log(1.0 + t * LONGER / SHORTEST) / LONGER; }

void main() {
  vec2 screen = ((gl_FragCoord.xy + nudge) / pixels) * 2.0 - 1.0;
  vec3 ray = normalize(look * vec3(screen * lens, 1.0));

  // Firm clouds only begin behind the mist, and only where something shows through it. From below nobody ever sees them.
  vec4 mist = mistAround(ray);
  float start = 0.5 * CLOSE * arriving(), end = mist.a > 0.0 && eye.y > UNDERSIDE ? FARTHEST : 0.0;
  if (eye.y > ROOF) {
    if (ray.y >= 0.0) end = 0.0;
    else start = max(start, (ROOF - eye.y) / ray.y);
  } else if (ray.y > 0.0) end = min(end, (ROOF - eye.y) / ray.y);
  if (ray.y < 0.0) end = min(end, (FLOOR - eye.y) / ray.y);

  float shows = 1.0, reach = 0.0, seen = 0.0, solid = 0.0, solidAt = 0.0;
  vec3 color = vec3(0.0);
  float title = ray.z < 0.0 ? (eye.z - titleAt.z) / -ray.z : 1e6;
  front = vec4(0.0, 0.0, 0.0, 1.0);
  bool passed = false;
  vec3 onward = towardsCamera(ray);

  // In clear air and in mist all steps stand on one ladder, and the grain moves the whole ladder by up to
  // one step. So the steps of all frames together leave no gaps and show no rings.
  float random = grain(gl_FragCoord.xy);
  j = fract(random * 3.0 + 0.3);
  float n = stepsUntil(start), last = stepsUntil(end);
  n += max(1.0, (last - n) / (ON_THE_WAY * float(steps))) * random;
  float t = distanceAfter(n), before = t, denseBefore = 0.0, size = 0.0;
  vec3 lightBefore = vec3(0.0);
  for (int i = 0; i < 200; i++) {
    if (i >= steps || t >= end || shows < 0.01) break;
    if (!passed && t > title) {
      passed = true;
      front = vec4(throughAir(color, 1.0 - shows, reach / max(seen, 0.001), ray), shows);
    }
    vec3 p = eye + ray * t;
    // The fewer steps are left, the wider they get. So every ray gets to the end, and no cloud is missing.
    float wide = max(1.0, (last - stepsUntil(t)) / (ON_THE_WAY * float(steps - i)));
    float rung = (SHORTEST + LONGER * t) * wide;
    if (size == 0.0) {
      float skip = floor(stepsUntil(t + clearAround(p)) - n);
      if (skip > wide) { before = t; denseBefore = 0.0; n += skip; t = distanceAfter(n); continue; }
    }
    float blur = log2((max(t, 0.01) * finest.x + finest.y) * float(textureSize(shapes, 0).x) / TILE);
    float dense = cloudAt(p, blur, 2), deep = within, open = standsOut;
    float thick = 0.5 * (dense + denseBefore) * (t - before) * THICKNESS;
    if (thick > 1.0 && t - before > rung * 0.1) {
      // Too much cloud for one step: its edge and its light would be missed. Go back and take a shorter one.
      size = max((t - before) * clamp(0.6 / thick, 0.2, 0.6), rung * 0.1);
      t = before + size;
      continue;
    }
    if (dense + denseBefore > 0.0) {
      // The light at the very edge counts too. Otherwise the first step inside would decide how bright a cloud is.
      if (denseBefore == 0.0) lightBefore = lightAt(eye + ray * before, ray, before, blur, onward, open);
      vec3 here = dense > 0.0 ? lightAt(p, ray, t, blur, onward, open) : lightBefore;
      // Between two steps, the light and what shows through fade by the same share on every bit of the way.
      vec3 fades = thick + log(max(lightBefore, 1e-5) / max(here, 1e-5));
      fades = mix(fades, vec3(0.002), lessThan(abs(fades), vec3(0.002)));
      color += shows * thick * lightBefore * (1.0 - exp(-fades)) / fades;
      float gone = 1.0 - exp(-thick);
      reach += shows * gone * mix(before, t, 0.5);
      seen += shows * gone;
      // Only real cloud says how far away things are. Otherwise the thin mist close by would set the pace for all that is behind it.
      if (max(dense, denseBefore) > THIN) { solid += shows * gone; solidAt += shows * gone * mix(before, t, 0.5); }
      shows *= 1.0 - gone;
      lightBefore = here;
    }
    before = t;
    denseBefore = dense;
    // The closer the edge of a cloud, the shorter the steps. So every ray finds the same edge, and none misses a thin piece.
    // The thicker the cloud, the shorter too. Far away from all edges the ray goes back onto the ladder.
    size = min(abs(deep), 0.9 / (THICKNESS * max(dense, 0.001))) * (0.5 + 0.4 * random);
    size = dense > THIN || size < rung ? clamp(size, rung * 0.1, rung) : 0.0;
    if (size > 0.0) t += size;
    else { n += floor(stepsUntil(t) - n + 0.01) + wide; t = distanceAfter(n); }
  }
  if (seen > 0.0) {
    reach /= seen;
    color = throughAir(color, 1.0 - shows, reach, ray);
  }
  shows = nothingLeft(shows);
  if (!passed) front = vec4(color, shows);
  light = vec4(color, shows);
  // The mist lies in front of all that.
  front = vec4(mist.rgb + mist.a * front.rgb, mist.a * front.a);
  light = vec4(mist.rgb + mist.a * light.rgb, mist.a * light.a);
  distance_ = vec4(solid > 0.003 ? solidAt / solid : FARTHEST, 0.0, 0.0, 1.0);
}
