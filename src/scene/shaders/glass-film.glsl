// The fog on the glass, drawn once. Alpha = how thick it is. Red and green = the slope of the water, 0.5 = flat.
precision highp float;

in vec2 uv;
out vec4 color;

uniform vec2 glassHalf;
uniform sampler2D glassWet;     // where the glass is wetter and where drier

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

float rough(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) {
    sum += size * hills(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
    size *= 0.5;
  }
  return sum;
}

void main() {
  vec2 p = (uv * 2.0 - 1.0) * glassHalf;
  vec2 inside = glassHalf - abs(p);
  float rim = min(inside.x, inside.y) + 0.10 * (rough(p * 2.2) - 0.5);
  float fog = 0.12;
  fog += 0.55 * smoothstep(0.32, 0.0, rim);
  fog += 0.26 * smoothstep(0.3, -1.0, p.y / glassHalf.y);
  fog += 0.42 * texture(glassWet, uv).r;
  fog += 0.90 * (rough(p * vec2(2.3, 1.4) + 3.0) - 0.48);
  fog += 0.55 * (rough(p * vec2(11.0, 1.6) + 11.0) - 0.48);
  fog += 0.30 * (rough(p * 40.0) - 0.48);
  color = vec4(0.5, 0.5, 0.0, clamp(fog, 0.03, 1.0));
}
