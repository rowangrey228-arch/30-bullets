// Scales the small cloud picture up with soft curves instead of straight lines.
vec4 soften(sampler2D picture, vec2 at, vec2 size) {
  at = at * size - 0.5;
  vec2 i = floor(at), f = at - i;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
  vec2 w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  vec2 w3 = f3 / 6.0;
  vec2 w2 = 1.0 - w0 - w1 - w3;
  vec2 a = w0 + w1, b = w2 + w3;
  vec2 pa = (i - 0.5 + w1 / a + 0.0) / size, pb = (i + 1.5 + w3 / b) / size;
  return (texture(picture, vec2(pa.x, pa.y)) * a.x + texture(picture, vec2(pb.x, pa.y)) * b.x) * a.y
       + (texture(picture, vec2(pa.x, pb.y)) * a.x + texture(picture, vec2(pb.x, pb.y)) * b.x) * b.y;
}
