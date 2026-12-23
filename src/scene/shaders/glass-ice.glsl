// One blade of ice: a ridge that ends in a point, with fine barbs on both sides. Red and
// green = which way its surface leans, alpha = how thick the ice is.
precision highp float;

in vec2 at;
flat in vec4 lies;
flat in vec4 shape;
out vec4 color;

uniform float glassGrain;
uniform float glassFine;

const float BARBS = 1.8;      // from one barb to the next, in grains

float random(float cell, float side) {
  return fract(sin(cell * 12.9898 + side * 78.233 + shape.w * 377.19) * 43758.5453);
}

// Soft random hills from 0 to 1.
float hills(vec2 p) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  vec4 h = fract(sin(vec4(dot(i, vec2(127.1, 311.7)), dot(i + vec2(1.0, 0.0), vec2(127.1, 311.7)), dot(i + vec2(0.0, 1.0), vec2(127.1, 311.7)), dot(i + 1.0, vec2(127.1, 311.7)))) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}

void main() {
  float pixel = 1.0 / glassFine, along = clamp(at.x / lies.z, 0.0, 1.0);
  float off = at.y - 0.5 * lies.w * along * along * lies.z;
  float over = max(max(-at.x, at.x - lies.z), 0.0);

  float thick = max(mix(shape.y, shape.z, along), 0.6 * pixel);
  float cover = clamp((thick - length(vec2(off, over))) / pixel + 0.5, 0.0, 1.0);
  vec2 lean = vec2(0.0, clamp(off / thick, -1.0, 1.0) * 0.9);

  if (shape.x > 0.0 && over == 0.0) {
    // The barbs lean forward too. No two are of the same length.
    float side = sign(off), far = abs(off), gap = BARBS * glassGrain;
    float place = (at.x - far * 0.62) / gap + (side > 0.0 ? 0.5 : 0.0) + shape.w;
    float cell = floor(place), aside = fract(place) - 0.5 + 0.34 * (random(cell, side + 5.0) - 0.5);
    float left = 1.0 - far / (shape.x * (0.55 + 0.75 * random(cell, side)) * smoothstep(1.02, 0.55, along));
    if (left > 0.0) {
      float barb = 0.62 * clamp((0.36 * sqrt(left) - abs(aside)) * gap / pixel + 0.5, 0.0, 1.0);
      float film = 0.22 * smoothstep(0.0, 0.3, left);
      if (max(barb, film) > cover) {
        cover = max(barb, film);
        lean = vec2(aside * 1.5, side * 0.3);
      }
    }
  }
  if (cover < 0.004) discard;
  float turn = lies.w * along;
  lean = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * lean;
  lean = mat2(lies.x, lies.y, -lies.y, lies.x) * lean;
  // Thin ice lets more light through. In some places it is thick and crusted, in others nearly gone.
  float white = mix(0.42, 1.0, smoothstep(0.3, 0.9, shape.y / glassGrain)) * (0.75 + 0.25 * shape.w);
  vec2 place = gl_FragCoord.xy * pixel / glassGrain;
  white *= 0.30 + 0.62 * hills(place / 46.0) + 0.34 * hills(place / 13.0 + 9.0) + 0.22 * hills(place / 2.2 + 30.0);
  color = vec4(lean * 0.5 + 0.5, 0.0, min(cover * white, 1.0));
}
