// The cloud layer seen from straight above, 512 pixels wide:
// red = how high the tops reach, green = how closed the layer is,
// blue = thin high clouds for the sky, alpha = soft variation.
in vec2 uv;
out vec4 color;

float flatDomes(vec2 at, float level, int cells) {
  return domes(vec3(at, level), cells);
}

void main() {
  // Bend everything a little, so the domes don't sit in rows.
  vec2 bend = vec2(hills(vec3(uv, 0.13), 6), hills(vec3(uv, 0.71), 6));
  vec2 at = uv + bend * 0.035;

  float swell = hills(vec3(at, 0.31), 3) * 0.65 + hills(vec3(at, 0.47), 7) * 0.35;
  float lumps = flatDomes(at, 0.22, 8) * 0.52 + flatDomes(at, 0.58, 17) * 0.30 + flatDomes(at, 0.83, 37) * 0.18;
  float closed = 0.5 + swell * 0.55 + (lumps - 0.5) * 0.35;

  vec2 streak = vec2(uv.x + bend.x * 0.08, uv.y * 3.0 + bend.y * 0.1);
  float veil = hills(vec3(streak, 0.4), 4) * 0.5 + hills(vec3(streak, 0.6), 9) * 0.3 + hills(vec3(streak, 0.2), 23) * 0.2;

  color = vec4(
    clamp(0.30 + lumps * 0.62 + swell * 0.42, 0.0, 1.0),
    clamp(closed, 0.0, 1.0),
    clamp(veil * 0.5 + 0.5, 0.0, 1.0),
    clamp(swell * 0.5 + 0.5, 0.0, 1.0));
}
