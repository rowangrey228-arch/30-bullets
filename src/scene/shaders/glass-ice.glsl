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
  // Thin ice lets more light through.
  float white = mix(0.42, 1.0, smoothstep(0.3, 0.9, shape.y / glassGrain)) * (0.7 + 0.3 * shape.w);
  color = vec4(lean * 0.5 + 0.5, 0.0, cover * white);
}
