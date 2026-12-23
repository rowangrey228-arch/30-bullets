// Where there is cloud. The light in clouds.glsl only asks these two questions:
//   cloudAt      how much cloud is at a point, from 0 (clear air) to 1 (the thickest part)
//   clearAround  how far one can go from a point without meeting a cloud
uniform sampler3D mass;     // the big shapes
uniform sampler3D shapes;   // the billows on them
uniform sampler3D fine;     // and the finest detail
uniform vec2 way[4];        // the way of the camera, see camera.js
uniform float wayTop;       // the height where it starts
uniform float wayWidth;     // how far the clouds stay away from it

const float ROOF = 4.6;     // nothing is higher than this
const float FLOOR = -4.2;   // and nothing lower than this
const float SEA = 24.0;     // the big shapes repeat after this distance
const float TILE = 2.9;     // the billows after this one
const float FINE = 0.46;    // and the finest detail after this one
const float ROUGH = 0.34;   // the billows change the big shape by at most this much

// How far a point is from the way of the camera.
float fromWay(vec3 p) {
  float sunk = wayTop - p.y;
  vec2 beside = p.xz - way[0] - sunk * (way[1] + sunk * (way[2] + sunk * way[3]));
  vec2 slant = way[1] + sunk * (2.0 * way[2] + sunk * 3.0 * way[3]);
  float along = dot(beside, slant);
  return sqrt(max(dot(beside, beside) - along * along / (1.0 + dot(slant, slant)), 0.0));
}

// How deep a point is inside the big shapes, how much they billow and how thick they are.
vec4 massAt(vec3 p, float blur) {
  vec4 m = textureLod(mass, vec3((p.xz + drift) / SEA, (p.y - FLOOR) / (ROOF - FLOOR)), max(blur - 3.0, 0.0));
  m.r = min(m.r, fromWay(p) - wayWidth - smoothstep(1.0, 2.4, p.y) * 1.6);
  return m;
}

float clearAround(vec3 p) {
  return max(-massAt(p, 0.0).r - ROUGH, 0.0) * 0.8;
}

float cloudAt(vec3 p, float blur, int detail) {
  vec4 m = massAt(p, blur);
  float depth = m.r;
  if (depth < -ROUGH) return 0.0;
  float soft = 0.25;
  if (detail > 0) {
    vec3 q = vec3(p.x + drift.x, p.y * 1.25, p.z + drift.y);
    vec4 n = textureLod(shapes, q / TILE, blur);
    float lumps = mix(n.g, n.r, m.g);
    depth += (lumps - 0.42) * 0.60;
    soft = mix(0.20, 0.03, smoothstep(0.25, 0.60, lumps));
    if (detail > 1 && depth > -0.12) {
      vec4 f = textureLod(fine, (q.zxy + (n.bar - 0.5) * 0.12) / FINE, blur + 1.6);
      depth += (mix(f.g, f.r, m.g) - 0.45) * 0.17;
      float near = smoothstep(2.4, 0.8, distance(p, eye));
      if (near > 0.0 && depth > -0.04) {
        vec4 g = textureLod(fine, (q.yzx + (f.bar - 0.5) * 0.02) / 0.087, 0.0);
        depth += (mix(g.g, g.r, m.g) - 0.45) * 0.04 * near;
      }
    }
  }
  return smoothstep(0.0, soft, depth) * m.b;
}
