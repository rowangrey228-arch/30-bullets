// Where there is cloud. The light in clouds.glsl only asks these two questions:
//   cloudAt      how much cloud is at a point, from 0 (clear air) to 1 (the thickest part)
//   clearAround  how far one can go from a point without meeting a cloud
uniform sampler3D shapes;
uniform vec3 path;          // where the way down starts (x and z), and how wide it is
uniform vec4 towers[3];     // tall clouds: x, z, height and width

const float ROOF = 4.6;     // nothing is higher than this
const float FLOOR = -4.2;   // and nothing lower than this
const float MAP_SIZE = 30.0;
const float TILE = 4.2;
const float ROUGH = 0.62;   // the billows change the big shape by at most this much

// How deep a point is inside the big shape, without billows. Negative means outside.
float bigShape(vec3 p, float blur) {
  vec2 at = p.xz + drift;
  vec4 m = textureLod(map, at / MAP_SIZE, blur);
  float roof = mix(-0.6, 0.55 + m.r * 1.5, smoothstep(0.34, 0.56, m.g));
  for (int i = 0; i < 3; i++) {
    vec2 off = (p.xz - towers[i].xy) / towers[i].w;
    roof = max(roof, towers[i].z * (1.0 - dot(off, off) * (0.55 + 0.9 * m.r)));
  }
  float layer = min(roof - p.y, p.y + 0.15);
  // Below the layer hang loose clouds, fewer and fewer on the way down.
  float under = textureLod(map, (at.yx + p.y * vec2(0.9, -0.5)) / 9.0, blur + 1.0).r;
  float loose = min((under - 0.62) * 1.5 + p.y * 0.12, 0.3 - p.y);
  float depth = max(layer, loose);
  // The way down: thinner air with clouds on both sides.
  float side = length((p.xz - path.xy - vec2(0.0, p.y * SLOPE)) * vec2(1.0, 0.7));
  return min(depth, mix(9.0, side - path.z, smoothstep(2.6, 1.8, p.y)));
}

float clearAround(vec3 p) {
  return max(-bigShape(p, 0.0) - ROUGH, 0.0) * 0.7;
}

float cloudAt(vec3 p, float blur, int detail) {
  float depth = bigShape(p, blur);
  if (depth < -ROUGH) return 0.0;
  if (detail > 0) {
    vec3 q = vec3(p.x + drift.x, p.y, p.z + drift.y) / TILE;
    vec3 n = textureLod(shapes, q, blur).rgb;
    depth += (n.r * 0.62 + n.g * 0.30 + n.b * 0.16 - 0.62) * 0.85;
    if (detail > 1 && depth > -0.12) {
      vec3 f = textureLod(shapes, q.zxy * 4.7 + 0.37, blur + 1.0).rgb;
      depth += (f.r * 0.6 + f.g * 0.32 + f.b * 0.22 - 0.62) * 0.24;
    }
  }
  return smoothstep(0.0, 0.25, depth);
}
