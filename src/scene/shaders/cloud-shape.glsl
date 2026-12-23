// Where there is cloud: one closed sea of rounded heads, with mounds and valleys.
// The light in clouds.glsl only asks these three questions:
//   cloudAt      how much cloud is at a point, from 0 (clear air) to 1 (the thickest part)
//   clearAround  how far one can go from a point without meeting a cloud
//   mistAt       how thick the mist is there that takes the place of the deck around the camera
uniform sampler2D map;      // the sea seen from above, see map.glsl
uniform sampler3D shapes;   // the billows on it
uniform sampler3D fine;     // and the finest detail
uniform vec2 way;           // the camera flies from above the point (0, 0) of the sea to above this one, and then dives in
uniform vec2 goneFrom;      // the mist dissolves while the camera sinks from the first height to the second

const float TOP = 1.1;        // so high are the ordinary heads
const float UNDERSIDE = -0.2; // and so low is the underside of the sea
const float HILLS = 1.1;    // so much higher the mounds may be close to the camera's way,
const float FAR_HILLS = 1.9;  // and far away from it
const float ROOF = 3.1;     // no billow is higher than this
const float FLOOR = 0.1;    // and none lower than this
const float SEA = 48.0;     // the sea repeats after this distance
const float TILE = 2.9;     // the billows repeat after this distance
const float FINE = 0.46;    // and the finest detail after this one
const float ROUGH = 0.22;   // the billows change the deck by at most this much
const float CLOSE = 1.4;    // nothing firm is nearer to the camera than half of this, and from here on everything is
const float MIST = 0.14;    // instead there is mist, at most this thick
// Every pattern lies turned in space. Otherwise its repetitions would stand in rows that all lead to the horizon.
const mat3 TURNED = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.00, 0.48, 0.64, 0.60);

float within;               // cloudAt says here how deep a point lies in a cloud, or below 0 about how far away the next cloud is,
float standsOut;            // and whether a point lies in a fold between the billows (0) or on top of one (1)

// How high the mounds may be at a place. Close to the camera's way there are none,
// so that nothing firm ever comes near it.
float hillsAt(vec2 at) {
  float away = distance(at, way * clamp(dot(at, way) / dot(way, way), 0.0, 1.0));
  return smoothstep(1.5, 4.5, away) * mix(HILLS, FAR_HILLS, smoothstep(8.0, 26.0, away));
}

vec4 deckAt(vec3 p, float blur) {
  vec2 at = p.xz + drift;
  vec4 deck = textureLod(map, vec2(0.8 * at.x + 0.6 * at.y, 0.8 * at.y - 0.6 * at.x) / SEA, blur);
  deck.r += deck.a * hillsAt(p.xz);
  return deck;
}

// While the camera is high above the deck, all of it is firm. On the way down to the tops
// it turns into mist around the camera, so that nobody ever sees a cut through a cloud.
float arriving() {
  return 1.0 - smoothstep(TOP + 0.1, TOP + 0.6, eye.y);
}

// There is no pattern in the mist, so nothing in it can flicker. While the camera is above the tops,
// the mist lies between them. Under the tops it is the same in every direction and nobody sees through it,
// until it dissolves and the view into space opens. So the deck is never seen from below.
float mistAt(vec3 p) {
  // In both lines the smoothstep says how much of the clouds, the sky and the moon still shows, so that they go
  // out slowly and evenly. The mist is just as thick as that takes. The thickest still lets 0.006 of them through.
  float between = log(max(smoothstep(TOP - 0.2, TOP + 0.35, p.y), 0.006)) / log(0.006);
  float inside = log(max(smoothstep(TOP - 0.3, TOP + 0.25, eye.y), 0.006)) / log(0.006);
  float left = smoothstep(goneFrom.y, goneFrom.x, eye.y);
  return MIST * mix(arriving() * between, 1.0, inside) * left * left * left;
}

float clearAround(vec3 p) {
  return max(max(p.y - deckAt(p, 0.0).r, UNDERSIDE - p.y) - ROUGH, 0.0) * 0.7;
}

float cloudAt(vec3 p, float blur, int detail) {
  standsOut = 0.5;
  float firm = 1.0;
  if (detail > 1) {
    float close = CLOSE * arriving();
    firm = smoothstep(0.5 * close, close + 0.001, distance(p, eye));
    if (firm == 0.0) {
      within = -0.5 * CLOSE;
      return 0.0;
    }
  }
  float far = detail > 1 ? smoothstep(8.0, 45.0, distance(p, eye)) : 0.0;
  blur += 1.5 * far;
  vec4 deck = deckAt(p, max(blur - 1.0, 0.0));
  float depth = min((deck.r - p.y) * deck.b, p.y - UNDERSIDE);   // how deep in the deck, negative outside
  within = depth;
  standsOut = deck.g;
  if (depth < -ROUGH) return 0.0;
  float rises = clamp((p.y - UNDERSIDE) / (deck.r - UNDERSIDE), 0.0, 1.0);   // 0 at the underside, 1 at the top
  float soft = 0.15;
  if (detail > 0) {
    // Low, round billows, looked up at the height of the deck. So every place has exactly one top,
    // and no lump of cloud ever hangs in the air on its own.
    float high = mix(0.13, 0.21, rises) * mix(0.25, 1.25, deck.g) * (1.0 - 0.6 * far) * smoothstep(-ROUGH, 0.0, depth);
    vec3 q = vec3(p.x + drift.x, p.y * 1.25, p.z + drift.y);
    vec4 n = textureLod(shapes, TURNED * vec3(q.x, deck.r * 1.25, q.z) / TILE, blur);
    float big = smoothstep(0.15, 0.80, n.r);
    depth += (big - 0.5) * high;
    standsOut = clamp(standsOut + (big - 0.5) * 0.25, 0.0, 1.0);
    soft = mix(0.2, mix(0.15, 0.08, big), rises);
    if (detail > 1 && depth > -0.1) {
      vec4 f = textureLod(fine, (q * TURNED + (n.bab - 0.5) * 0.12) / FINE, blur + 1.6);
      float small = smoothstep(0.2, 0.8, f.r);
      depth += (small - 0.5) * high * 0.25;
      float near = 1.0 - smoothstep(0.8, 2.4, distance(p, eye));
      if (near > 0.0 && depth > -0.04) {
        vec4 g = textureLod(fine, (q + (f.bab - 0.5) * 0.02) / 0.087, 0.0);
        depth += (g.r - 0.5) * high * 0.07 * near;
      }
    }
  }
  within = depth;
  return smoothstep(0.0, soft, depth) * firm * firm * firm;
}
