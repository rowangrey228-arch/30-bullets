// The galaxy seen from straight above, drawn once at the start.
// Color = its light. Alpha = how much dark dust lies in front of what is behind it.
in vec2 uv;
out vec4 color;

uniform vec3 oldStars;     // warm, near the middle
uniform vec3 youngStars;   // bluish, in the arms
uniform vec3 discGlow;     // the faint light between the arms
uniform vec3 redGas;       // small glowing clouds where stars are born

const float TAU = 6.2831853;

mat2 turned(float angle) {
  float c = cos(angle), s = sin(angle);
  return mat2(c, -s, s, c);
}

// Noise with finer and finer detail.
float rough(vec2 p, float level, int cells) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 6; i++) {
    sum += size * hills(vec3(p, level + float(i) * 0.17), cells);
    cells *= 2;
    size *= 0.52;
  }
  return sum;
}

// Thin bright threads, for dust.
float threads(vec2 p, float level, int cells) {
  float sum = 0.0, size = 0.5, before = 1.0;
  for (int i = 0; i < 6; i++) {
    float ridge = 1.0 - abs(hills(vec3(p, level + float(i) * 0.13), cells)) * 1.7;
    ridge = ridge * ridge * before;
    sum += size * ridge;
    before = clamp(ridge * 1.6, 0.0, 1.0);
    cells *= 2;
    size *= 0.55;
  }
  return sum;
}

// How close a point is to the middle of an arm: 1 on it, 0 far from it.
float arm(float angle, float width) {
  float off = abs(mod(angle + TAU * 0.5, TAU) - TAU * 0.5);
  return exp(-off * off / (width * width));
}

void main() {
  vec2 p = uv * 2.0 - 1.0;
  float r = length(p);
  float wind = WINDING * log(r + 0.03);

  // Turning the picture back by the winding makes the arms straight, so noise
  // made there is stretched along the arms once it is wound up again.
  vec2 straight = turned(-wind) * p;
  vec2 q = straight * 0.5 + 0.5;
  float wobble = rough(q, 0.11, 3);
  float angle = atan(p.y, p.x) - wind + wobble * 0.75;

  float width = 0.42 + 0.22 * r;
  float main_ = arm(angle, width) + arm(angle - TAU * 0.5, width * 0.95) * 0.92;
  float minor = arm(angle - TAU * 0.27, width * 0.6) * 0.45 + arm(angle - TAU * 0.74, width * 0.55) * 0.38;
  minor *= smoothstep(0.2, 0.45, r);
  float arms = main_ + minor;

  float clumps = rough(q, 0.37, 9) * 0.5 + rough(uv, 0.61, 11) * 0.6;
  float fade = exp(-r / 0.30) * smoothstep(1.0, 0.72, r);
  float inner = smoothstep(0.03, 0.20, r);

  vec3 light = discGlow * fade * (0.75 + clumps * 0.6);
  light += oldStars * exp(-r / 0.105) * 1.6;
  float lit = arms * inner * exp(-r / 0.44) * smoothstep(1.0, 0.7, r);
  light += mix(oldStars * 0.7, youngStars, smoothstep(0.08, 0.36, r)) * lit * pow(max(0.62 + clumps * 1.25, 0.0), 2.0);

  // Knots where new stars light up the gas around them.
  float seeds = domes(vec3(uv, 0.5), 90);
  float knots = smoothstep(0.80, 0.97, seeds) * smoothstep(0.55, 1.15, arms + clumps * 0.8);
  light += redGas * knots * exp(-r / 0.5) * smoothstep(0.12, 0.25, r) * 0.9;
  float bright = smoothstep(0.84, 0.98, domes(vec3(uv, 0.8), 130)) * smoothstep(0.4, 1.1, arms + clumps);
  light += youngStars * bright * exp(-r / 0.45) * 1.2 * smoothstep(0.1, 0.2, r);

  // Dust gathers along the inner edge of the arms and in fine threads across them.
  float edge = arm(angle + 0.42, width * 0.42) + arm(angle + 0.42 - TAU * 0.5, width * 0.42);
  float fine = threads(q, 0.23, 7);
  float dust = edge * (0.55 + fine) * 1.25 + fine * fine * 0.85 * smoothstep(0.1, 0.9, arms + 0.25);
  dust *= smoothstep(0.045, 0.16, r) * exp(-r / 0.50) * 1.5 * smoothstep(1.0, 0.6, r);
  dust = clamp(dust * 0.62, 0.0, 1.0);

  color = vec4(light, dust);
}
