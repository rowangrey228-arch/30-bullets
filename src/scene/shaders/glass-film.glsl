// The fog on the glass, drawn once. Alpha = how thick it is. Red and green = which way the
// mist leans at every spot, 0.5 = flat: it is made of drops too small to see one by one.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 glassHalf;
uniform float glassGrain;      // about one pixel of the page, in letter heights
uniform sampler2D glassWet;    // where the glass is wetter and where drier
uniform sampler2D glassIcy;    // how much ice is around every place

float random(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

// Soft random hills from 0 to 1.
float hills(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(random(i), random(i + vec2(1.0, 0.0)), f.x),
             mix(random(i + vec2(0.0, 1.0)), random(i + vec2(1.0, 1.0)), f.x), f.y);
}

// Hills with smaller hills on them, about as often above 0 as below.
float rough(vec2 p) {
  float sum = -0.48, size = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += size * hills(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum;
}

// Mist: drops too tiny to have a shape, only a bright and a dark side.
float mist(vec2 p) {
  return hills(p) + 0.7 * hills(p * 0.47 + 50.0);
}

void main() {
  vec2 p = (uv * 2.0 - 1.0) * glassHalf;
  // Fog settles first where the glass is coldest: along the edges, most of all below.
  vec2 inside = glassHalf - abs(p) + 0.24 * rough(p * 2.1) + 0.08 * rough(p * 9.0);
  float fog = 0.25;
  fog += (p.x < 0.0 ? 0.42 : 0.34) * smoothstep(0.26, 0.0, inside.x);
  fog += p.y < 0.0 ? 0.42 * smoothstep(0.34, 0.0, inside.y) : 0.28 * smoothstep(0.24, 0.0, inside.y);
  fog += 0.34 * (texture(glassWet, uv).r - 0.4);
  fog += 0.36 * rough(p * vec2(1.9, 1.2) + 3.0);
  // Where water ran down earlier, long bands with ragged borders are left.
  float ragged = 0.55 * rough(p * vec2(4.0, 1.7) + 5.0) + 0.16 * rough(p * vec2(19.0, 11.0));
  float ran = rough(vec2(p.x * 4.6 + ragged, p.y * 0.5) + 11.0) + 0.05 * rough(p * 2.6 + 40.0);
  fog += 0.13 * smoothstep(-0.05, 0.05, ran) - 0.06;
  // Growing ice takes the water out of the air around it, so the fog leaves a clear rim there.
  fog *= 1.0 - 0.8 * smoothstep(0.03, 0.35, texture(glassIcy, uv).r + 0.12 * rough(p * 8.0));
  // A crust of tiny crystals sits along the edges.
  vec2 rim = glassHalf - abs(p);
  float crust = smoothstep(0.16, 0.0, min(rim.x, rim.y) + 0.3 * rough(p * 6.0));
  fog += crust * (0.10 + 0.9 * max(rough(p / (glassGrain * 5.0)) + 0.12, 0.0));
  fog = clamp(fog, 0.02, 1.0);
  vec2 at = p / (glassGrain * 1.15);
  vec2 lean = vec2(mist(at) - mist(at + vec2(0.6, 0.0)), mist(at) - mist(at + vec2(0.0, 0.6)));
  color = vec4(clamp(lean, -1.0, 1.0) * 0.5 + 0.5, 0.0, fog);
}
