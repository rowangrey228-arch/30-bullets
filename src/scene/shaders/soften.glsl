// Reads a small picture between its pixels with a curve that keeps edges crisp (Catmull-Rom).
vec4 betweenPixels(sampler2D picture, vec2 at, vec2 size) {
  vec2 spot = at * size, center = floor(spot - 0.5) + 0.5, f = spot - center;
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (0.5 * f - 0.5);
  vec2 inner = 1.0 - w0 - w3;
  vec2 a = (center - 1.0) / size, b = (center + w2 / inner) / size, c = (center + 2.0) / size;
  // The four corners count so little that they can be left out.
  vec4 sum = textureLod(picture, b, 0.0) * (inner.x * inner.y)
    + textureLod(picture, vec2(b.x, a.y), 0.0) * (inner.x * w0.y)
    + textureLod(picture, vec2(a.x, b.y), 0.0) * (w0.x * inner.y)
    + textureLod(picture, vec2(c.x, b.y), 0.0) * (w3.x * inner.y)
    + textureLod(picture, vec2(b.x, c.y), 0.0) * (inner.x * w3.y);
  return sum / (inner.x * inner.y + inner.x * w0.y + w0.x * inner.y + w3.x * inner.y + inner.x * w3.y);
}

// Enlarges the cloud picture to the size of the screen.
vec4 soften(sampler2D picture, vec2 at, vec2 size) {
  return max(betweenPixels(picture, at, size), 0.0);
}
