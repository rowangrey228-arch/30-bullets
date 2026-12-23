// The galaxy seen from straight above, painted once at the start.
// Color = its light. Alpha = how much dark dust lies in front of what is behind it.
precision highp float;
precision highp int;

in vec2 uv;
out vec4 color;

uniform vec3 oldStars;     // warm, near the middle
uniform vec3 youngStars;   // bluish, in the arms
uniform vec3 discGlow;     // the faint light between the arms
uniform vec3 redGas;       // small glowing clouds where stars are born

const float TAU = 6.2831853;

// Three random numbers from 0 to 1 for every cell.
vec3 random3(ivec3 cell) {
  uvec3 v = uvec3(cell) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return vec3(v >> 8u) / 16777215.0;
}

// Smooth hills and valleys, about -1 to 1.
float hills(vec2 p, int kind) {
  vec2 i = floor(p), f = p - i;
  ivec2 c = ivec2(i);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(random3(ivec3(c, kind)).xy * 2.0 - 1.0, f);
  float b = dot(random3(ivec3(c + ivec2(1, 0), kind)).xy * 2.0 - 1.0, f - vec2(1.0, 0.0));
  float d = dot(random3(ivec3(c + ivec2(0, 1), kind)).xy * 2.0 - 1.0, f - vec2(0.0, 1.0));
  float e = dot(random3(ivec3(c + ivec2(1, 1), kind)).xy * 2.0 - 1.0, f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y) * 1.7;
}

// The turning galaxy draws every cloud out into a streak. Big clouds live long
// and are drawn out far, small ones hardly. So a point is turned back by the
// age of each size of cloud before asking for its hills.
vec2 unwound(vec2 p, float winding, float age) {
  float a = age * winding, c = cos(a), s = sin(a);
  return vec2(p.x * c + p.y * s, p.y * c - p.x * s);
}

// Hills with finer and finer detail on them. `keep` is how strong each finer
// size is compared to the one before.
float rough(vec2 p, float winding, float size, float age, float keep, int kind, int depth) {
  float sum = 0.0, high = 0.5;
  for (int i = 0; i < depth; i++) {
    sum += high * hills(unwound(p, winding, age) * size + 9.7 * float(i), kind + i);
    size *= 2.07; age *= 0.72; high *= keep;
  }
  return sum;
}

// Curds and threads: like hills, but with sharp crests between round hollows.
float curds(vec2 p, float winding, float size, float age, float keep, int kind, int depth) {
  float sum = 0.0, high = 0.5;
  for (int i = 0; i < depth; i++) {
    sum += high * (0.42 - abs(hills(unwound(p, winding, age) * size + 5.3 * float(i), kind + i))) * 1.6;
    size *= 2.03; age *= 0.70; high *= keep;
  }
  return sum;
}

// Points of light, one in every cell, most of them faint and very few bright.
float sparkle(vec2 p, int kind, float sharp, float rare) {
  vec2 i = floor(p), f = p - i;
  float sum = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 star = random3(ivec3(ivec2(i) + ivec2(x, y), kind));
    vec2 away = vec2(x, y) + star.xy - f;
    sum += exp(-dot(away, away) * sharp) * rare / (star.z + rare);
  }
  return sum;
}

// How close an angle is to the middle of an arm: 1 on it, 0 far from it.
float arm(float angle, float width) {
  float off = abs(mod(angle + TAU * 0.5, TAU) - TAU * 0.5);
  return exp(-off * off / (width * width));
}

void main() {
  vec2 s = uv * 2.0 - 1.0;
  float away = length(s);
  color = vec4(0.0);
  if (away >= 1.0) return;
  vec2 p = s * MIDDLE / (1.0 - SQUEEZE * away);
  float r = length(p);

  float w = log(r + 0.05);
  vec2 o = p / pow(r + 0.08, 0.35);       // everything is finer near the middle
  float angle = atan(p.y, p.x) - WINDING * log(r + 0.03);

  // Large and small bends, so that no arm is an even curve.
  float bend = rough(o, w, 1.7, 1.6, 0.58, 11, 4) * 1.6;
  float phase = angle + bend;
  float along = hills(vec2(log(r + 0.03) * 2.3, 0.5), 31);
  float width = 0.42 + 0.25 * r;
  float arms = arm(phase, width) * (0.95 + 0.6 * along) + arm(phase - TAU * 0.5, width) * (0.85 - 0.6 * along)
             + smoothstep(0.2, 0.5, r) * (arm(phase - TAU * 0.27, width * 0.6) * 0.5 + arm(phase - TAU * 0.76, width * 0.55) * 0.45);
  float inner = smoothstep(0.05, 0.26, r);

  float clumps = rough(o, w, 4.5, 1.5, 0.80, 41, 7);

  // Old stars: a smooth disc.
  float disc = exp(-r / 0.21);
  vec3 light = mix(oldStars, discGlow, smoothstep(0.15, 0.7, r)) * disc * (0.85 + 0.3 * arms + 0.12 * clumps) * 0.9;

  // Young stars in the arms.
  float young = arms * exp(clumps * 2.4 - 0.9) * exp(-r / 0.32) * inner;
  light += youngStars * young * 0.8;

  // Star clusters.
  float crowd = pow(max(arms * 0.7 + clumps * 1.1, 0.0), 2.0) * exp(-r / 0.40) * inner;
  float points = sparkle(p * 70.0, 51, 30.0, 0.012) * 2.5 + sparkle(p * 160.0, 52, 18.0, 0.015) * 2.0 + sparkle(p * 380.0, 53, 9.0, 0.04) * 1.0;
  light += youngStars * points * crowd * 3.6;

  // Red clouds of gas.
  float nests = smoothstep(0.35, 0.75, arms * 0.6 + rough(o, w, 8.0, 1.3, 0.6, 61, 3) * 1.0);
  light += redGas * nests * (sparkle(p * 45.0, 62, 30.0, 0.012) * 1.6 + sparkle(p * 110.0, 63, 14.0, 0.02)) * exp(-r / 0.5) * smoothstep(0.12, 0.3, r) * 1.6;

  // Dust: lanes along the inner edge of the arms, and crumbly clouds everywhere.
  float crumbs = curds(o + 0.03 * vec2(hills(o * 9.0, 81), hills(o * 9.0, 82)), w, 5.0, 1.6, 0.82, 83, 7);
  float lanePhase = angle + bend - 0.55 + crumbs * 0.35;
  float lane = arm(lanePhase, 0.26) + arm(lanePhase - TAU * 0.5, 0.26);
  float dust = exp(crumbs * 3.0 - 2.1) * (0.5 + 0.7 * arms + 2.2 * lane);
  dust *= smoothstep(0.015, 0.14, r) * exp(-r / 0.55) * smoothstep(1.3, 0.7, r);
  dust = 1.0 - exp(-dust * 0.9);

  // Half of the stars are in front of the dust, half behind it.
  light *= 0.20 + 0.80 * exp(-dust * 3.4 * vec3(0.66, 1.0, 1.5));
  light *= smoothstep(1.4, 0.9, r);

  color = vec4(sqrt(light / 3.0), dust);
}
