// Blends the newest rays into the picture of the frames before, after moving that
// to where the clouds are now. The longer a place has been in view, the finer it gets.
precision highp float;

in vec2 uv;
layout(location = 0) out vec4 light;
layout(location = 1) out vec4 seen;    // how many frames this pixel has seen

uniform sampler2D rays;
uniform sampler2D usual;      // the average around every ray, and how much its neighbors differ
uniform sampler2D spread;
uniform sampler2D earlier;
uniform sampler2D frames;
uniform float known;          // 0 when there is no earlier picture
uniform vec2 size;            // of the finished picture, in pixels
uniform vec2 pixels;          // how many rays there are, across and down
uniform vec2 nudge;           // where the rays went through their blocks
uniform vec2 lens;
uniform mat3 look;
uniform mat3 backBefore;      // from the world into the earlier picture
uniform vec3 moved;           // how far camera and clouds have moved since then
uniform float flying;         // 0 while only the clouds drift, 1 while the camera moves

const float LONG = 192.0;     // how many frames a calm picture remembers
const float SHORT = 14.0;     // and a fast one
const float ENOUGH = 12.0;    // so many rays make a pixel calm
const float FINEST = 0.47;    // how far a ray counts in the finished picture, in its pixels
const float LOOSE = 1.25;     // how far from the usual an earlier color may be while moving

#include soften

float brightness(vec3 color) {
  return dot(color, vec3(0.25, 0.5, 0.25));
}

void main() {
  // The rays were nudged, so their picture sits slightly to one side.
  vec2 at = uv * pixels - nudge;
  vec4 average = textureLod(usual, at / pixels, 0.0);
  vec3 around = textureLod(spread, at / pixels, 0.0).xyz;

  // Where this piece of cloud was in the earlier picture.
  vec3 ray = normalize(look * vec3((uv * 2.0 - 1.0) * lens, 1.0));
  vec3 before = backBefore * (ray + moved * around.z);
  vec2 was = before.xy / before.z / lens * 0.5 + 0.5;
  float fast = smoothstep(0.3, 2.5, length((was - uv) * size));
  vec4 memory = betweenPixels(earlier, was, vec2(textureSize(earlier, 0)));
  // "Not a number" fails every comparison. If one ever gets into the picture, it's forgotten here instead of spreading.
  bool kept = known > 0.5 && before.z > 0.0 && was == clamp(was, 0.0, 1.0) && dot(abs(memory), vec4(1.0)) < 1e6;

  vec4 old = average;
  float count = 0.0;
  if (kept) {
    old = max(memory, 0.0);
    count = min(textureLod(frames, was, 0.0).r, mix(LONG, SHORT, fast));
    // While flying, colors that can't be right here any more are pulled back to the usual ones.
    vec4 off = old - average;
    float far = max(abs(brightness(off.rgb)) / (around.x * LOOSE + 0.002), abs(off.a) / (around.y * LOOSE + 0.005));
    if (far > 1.0) {
      old = mix(old, average + off / far, flying);
      count = mix(count, count / far, flying);
    }
  }

  // At first many rays count for each pixel, which is soft but calm. The more there are, the fewer are needed.
  float ratio = pixels.x / size.x;
  float reach = sqrt(max(ENOUGH / (4.7 * (count + 1.0)), FINEST * FINEST * ratio * ratio));
  vec2 center = floor(at) + 0.5, off = at - center;
  float area = 6.283 * reach * reach;
  float weight = exp(-0.5 * dot(off, off) / (reach * reach)) * sqrt(1.0 + area * area) / area;
  vec4 fresh = textureLod(rays, (center + off * smoothstep(0.2, 0.45, reach)) / pixels, 0.0);
  fresh = mix(fresh, average, smoothstep(0.4, 0.7, reach));

  light = mix(old, fresh, weight / (0.5 * count + weight));
  seen = vec4(count + 1.0, 0.0, 0.0, 1.0);
}
