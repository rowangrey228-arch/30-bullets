// Where there is cloud. The light in clouds.glsl only asks these two questions:
//   cloudAt      how much cloud is at a point, from 0 (clear air) to 1 (the thickest part)
//   clearAround  how far one can go from a point without meeting a cloud
uniform sampler3D mass;     // the big shapes, see cloud-mass.glsl
uniform sampler3D shapes;   // the billows on them
uniform sampler3D fine;     // and the finest detail
uniform vec4 wayX;          // where the camera's way down passes at each height, see cloud-shape.js
uniform vec4 wayZ;
uniform vec2 wayEnds;       // the lowest and the highest point of this way
uniform vec2 goneFrom;      // the clouds dissolve while the camera sinks from the first height to the second
uniform vec3 gapAt;         // where a gap in the clouds begins,
uniform vec3 gapTo;         // and which way it leads: to the moon

const float ROOF = 3.8;     // nothing is higher than this
const float FLOOR = -4.4;   // and nothing lower than this
const float SEA = 24.0;     // the big shapes repeat after this distance
const float TILE = 2.9;     // the billows repeat after this distance
const float FINE = 0.46;    // and the finest detail after this one
const float ROUGH = 0.36;   // the billows change the big shapes by at most this much
const float MIST = 0.045;   // how thick the mist is through which the camera flies

float within;               // cloudAt says here how deep a point lies in a cloud, or below 0 about how far away the next cloud is,
float standsOut;            // and whether a point lies in a fold between the billows (0) or on top of one (1)

// The clouds make room for the camera: 1 on its way down, 0 well beside it.
float onTheWay(vec3 p, float swells) {
  float y = clamp(p.y, wayEnds.x, wayEnds.y);
  vec4 powers = vec4(1.0, y, y * y, y * y * y);
  vec2 off = (p.xz - vec2(dot(wayX, powers), dot(wayZ, powers))) * vec2(1.0, 0.75);
  float room = 1.55 + 1.6 * smoothstep(1.2, 2.4, p.y) + (swells - 0.5) * 1.4;
  return smoothstep(1.0, 0.0, dot(off, off) / (room * room));
}

// And they are torn open once more towards the moon.
float inTheGap(vec3 p, float swells) {
  vec3 off = p - gapAt;
  float along = dot(off, gapTo);
  off -= gapTo * along;
  float room = 0.8 + 0.10 * max(along, 0.0) + (swells - 0.5) * 1.2;
  return smoothstep(1.0, 0.0, dot(off, off) / (room * room)) * smoothstep(-0.8, 0.3, along);
}

vec4 massAt(vec3 p) {
  return textureLod(mass, vec3((p.xz + drift) / SEA, (p.y - FLOOR) / (ROOF - FLOOR)), 0.0);
}

float clearAround(vec3 p) {
  return max(-massAt(p).r - ROUGH, 0.0) * 0.8;
}

float cloudAt(vec3 p, float blur, int detail) {
  standsOut = 0.5;
  vec4 m = massAt(p);
  within = m.r;
  if (m.r < -ROUGH) return 0.0;
  float room = onTheWay(p, m.a);
  float depth = m.r - max(room, inTheGap(p, m.a)) * 1.1;
  // Before the camera leaves the last clouds, they dissolve.
  float gone = detail > 1 ? smoothstep(goneFrom.x, goneFrom.y, eye.y) : 0.0;
  depth -= gone * 1.2;
  float soft = 0.25, wisps = 0.4;
  if (detail > 0) {
    vec3 q = vec3(p.x + drift.x, p.y * 1.25, p.z + drift.y);
    vec4 n = textureLod(shapes, q / TILE, blur);
    // Only what is joined to a big cloud is round. Loose shreds are always torn.
    float bulges = m.g * smoothstep(-0.22, 0.02, depth);
    float lumps = mix(n.g, n.r, bulges);
    wisps = n.g;
    standsOut = lumps;
    depth += (lumps - 0.42) * 0.60;
    soft = mix(0.26, 0.03, smoothstep(0.25, 0.60, lumps) * (0.35 + 0.65 * m.g));
    if (detail > 1 && depth > -0.12) {
      vec4 f = textureLod(fine, (q.zxy + (n.bar - 0.5) * 0.12) / FINE, blur + 1.6);
      float small = mix(f.g, f.r, bulges);
      depth += (small - 0.45) * 0.17;
      standsOut += (small - 0.45) * 0.6;
      wisps = wisps * 0.6 + f.g * 0.4;
      float near = smoothstep(2.4, 0.8, distance(p, eye));
      if (near > 0.0 && depth > -0.04) {
        vec4 g = textureLod(fine, (q.yzx + (f.bar - 0.5) * 0.02) / 0.087, 0.0);
        depth += (mix(g.g, g.r, bulges) - 0.45) * 0.04 * near;
      }
    }
  }
  within = depth;
  float dense = smoothstep(0.0, soft, depth) * mix(0.45, 1.0, smoothstep(0.1, 0.6, wisps));
  // Where the camera passes, mist is left of the clouds: thin between their tops, thicker near their undersides.
  float misty = 0.35 + 0.5 * smoothstep(0.35, 0.0, abs(p.y - 1.35)) + 1.2 * smoothstep(0.4, 0.0, abs(p.y + 0.02));
  float mist = room * smoothstep(-0.15, 0.35, m.r) * misty * wisps * MIST;
  return max(dense, mist * (1.0 - gone));
}
