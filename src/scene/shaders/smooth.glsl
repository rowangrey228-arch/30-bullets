// Blends the newest picture of the clouds with the earlier ones, after moving
// those to where the clouds are now. Few rays per frame add up to a fine, calm picture.
precision highp float;

in vec2 uv;
layout(location = 0) out vec4 light;

uniform sampler2D fresh;
uniform sampler2D distances;
uniform sampler2D earlier;
uniform vec2 pixels;      // size of the fresh picture
uniform vec2 nudge;
uniform vec2 lens;
uniform mat3 look;
uniform vec3 eye;
uniform mat3 lookBefore;
uniform vec3 eyeBefore;
uniform float keep;       // how much of the earlier picture stays

void main() {
  // The rays were nudged, so the fresh picture sits slightly to one side.
  vec2 at = uv * pixels - nudge;
  vec2 center = floor(at) + 0.5;
  vec2 off = at - center;
  vec4 now = texture(fresh, at / pixels);

  vec4 low = now, high = now;
  float reach = 1e6;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 spot = (center + vec2(x, y)) / pixels;
    vec4 near = texture(fresh, spot);
    low = min(low, near);
    high = max(high, near);
    reach = min(reach, texture(distances, spot).r);
  }

  vec3 ray = look * vec3((uv * 2.0 - 1.0) * lens, 1.0);
  vec3 spot = eye + normalize(ray) * reach - eyeBefore;
  vec3 seen = spot * lookBefore;
  vec2 was = seen.xy / seen.z / lens * 0.5 + 0.5;

  // Pixels right on top of a ray count more than pixels between rays.
  float trust = exp(-2.2 * dot(off, off));
  float share = (1.0 - keep) * mix(0.35, 1.0, trust);
  if (seen.z <= 0.0 || was.x < 0.0 || was.x > 1.0 || was.y < 0.0 || was.y > 1.0) share = 1.0;
  vec4 before = clamp(texture(earlier, was), low, high);
  light = mix(before, now, share);
}
