// The cloud layer seen from straight above, 512 pixels wide:
// red = how high the heaps reach, green = how closed the layer is,
// blue = where clouds grow tall, alpha = soft variation.
in vec2 uv;
out vec4 color;

void main() {
  vec2 bend = vec2(hills(vec3(uv, 0.13), 5), hills(vec3(uv, 0.71), 5));
  vec2 at = uv + bend * 0.045;
  float swell = hills(vec3(at, 0.31), 2) * 0.6 + hills(vec3(at, 0.47), 5) * 0.4;
  float closed = 0.62 + swell * 0.75 + hills(vec3(at, 0.77), 11) * 0.18;
  float grows = 0.42 + hills(vec3(at, 0.09), 3) * 0.95 + hills(vec3(at, 0.59), 7) * 0.4;
  float heap = heads(vec3(at, 0.22), 7);
  float lumps = heap * 0.55 + heads(vec3(at, 0.58), 14) * mix(0.18, 0.40, heap) + heads(vec3(at, 0.83), 29) * 0.14;
  color = clamp(vec4(lumps * 1.25 - 0.08, closed, grows, swell * 0.5 + 0.5), 0.0, 1.0);
}
