// Where there is cloud: one flat, closed deck of rounded heads side by side.
// The light in clouds.glsl only asks these two questions:
//   cloudAt      how much cloud is at a point, from 0 (clear air) to 1 (the thickest part)
//   clearAround  how far one can go from a point without meeting a cloud
uniform sampler2D map;      // the deck seen from above, see map.glsl
uniform sampler3D shapes;   // the billows on it
uniform sampler3D fine;     // and the finest detail
uniform vec2 goneFrom;      // the deck dissolves while the camera sinks from the first height to the second

const float TOP = 1.1;        // so high are the tops of the deck
const float UNDERSIDE = -0.2; // and so low is its underside
const float ROOF = 1.4;     // no billow is higher than this
const float FLOOR = -0.6;   // and none lower than this
const float SEA = 24.0;     // the deck repeats after this distance
const float TILE = 2.9;     // the billows repeat after this distance
const float FINE = 0.46;    // and the finest detail after this one
const float ROUGH = 0.22;   // the billows change the deck by at most this much
const float CLOSE = 1.4;    // this close around the camera the deck turns into mist
const float MIST = 0.075;   // and this is how thick the mist is
// Every pattern lies turned in space. Otherwise its repetitions would stand in rows that all lead to the horizon.
const mat3 TURNED = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.00, 0.48, 0.64, 0.60);

float within;               // cloudAt says here how deep a point lies in a cloud, or below 0 about how far away the next cloud is,
float standsOut;            // and whether a point lies in a fold between the billows (0) or on top of one (1)

vec4 deckAt(vec3 p, float blur) {
  vec2 at = p.xz + drift;
  return textureLod(map, vec2(0.8 * at.x + 0.6 * at.y, 0.8 * at.y - 0.6 * at.x) / SEA, blur);
}

float clearAround(vec3 p) {
  vec4 deck = deckAt(p, 0.0);
  return max(max(p.y - deck.r, deck.g - p.y) - ROUGH, 0.0) * 0.7;
}

float cloudAt(vec3 p, float blur, int detail) {
  standsOut = 0.5;
  vec4 deck = deckAt(p, max(blur - 1.0, 0.0));
  float inside = min((deck.r - p.y) * deck.b, p.y - deck.g);   // how deep in the deck, negative outside
  within = inside;
  bool misty = detail > 1 && p.y < TOP + 0.15 && p.y > deck.g - 0.15 && distance(p, eye) < CLOSE;
  if (inside < -ROUGH && !misty) return 0.0;
  // Before the camera leaves the last clouds, they dissolve.
  float gone = detail > 1 ? 1.0 - smoothstep(goneFrom.y, goneFrom.x, eye.y) : 0.0;
  float depth = inside - gone;
  float rises = clamp((p.y - deck.g) / (deck.r - deck.g), 0.0, 1.0);   // 0 at the underside, 1 at the top
  float soft = 0.15;
  vec4 n = vec4(0.5);
  if (detail > 0) {
    // Firm billows on the top, softer ones below. Outside of the deck there are none,
    // because no lump of cloud ever hangs in the air on its own.
    float high = mix(0.25, 0.42, rises) * smoothstep(-ROUGH, 0.0, depth);
    vec3 q = vec3(p.x + drift.x, p.y * 1.25, p.z + drift.y);
    n = textureLod(shapes, TURNED * q / TILE, blur);
    float big = smoothstep(0.15, 0.80, n.r);
    depth += (big - 0.5) * high;
    standsOut = big;
    soft = mix(0.2, mix(0.08, 0.03, big), rises);
    if (detail > 1 && depth > -0.1) {
      vec4 f = textureLod(fine, (q * TURNED + (n.bab - 0.5) * 0.12) / FINE, blur + 1.6);
      float small = smoothstep(0.2, 0.8, f.r);
      depth += (small - 0.5) * high * 0.5;
      standsOut = (big + small) * 0.5;
      float near = 1.0 - smoothstep(0.8, 2.4, distance(p, eye));
      if (near > 0.0 && depth > -0.04) {
        vec4 g = textureLod(fine, (q + (f.bab - 0.5) * 0.02) / 0.087, 0.0);
        depth += (g.r - 0.5) * high * 0.14 * near;
        standsOut += (g.r - 0.5) * 0.5 * near;
      }
    }
  }
  within = depth;
  float dense = smoothstep(0.0, soft, depth);
  if (detail > 1) {
    // Around the camera the deck is soft mist up to its tops, a little thicker here and thinner there.
    float mist = MIST * mix(0.7, 1.3, n.a) * smoothstep(-0.15, 0.15, min(TOP - p.y, p.y - deck.g) - gone);
    dense = mix(mist, dense, smoothstep(CLOSE * 0.5, CLOSE, distance(p, eye)));
  }
  return dense;
}
