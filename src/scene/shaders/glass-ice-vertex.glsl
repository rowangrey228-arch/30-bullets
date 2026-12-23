// Puts every blade of ice in its place on the panel. See glass-ice.js.
in vec3 position;
in vec4 blade;          // x, y, angle, length
in vec4 form;           // bend, how far its barbs reach, how thick it is at the start and at the end

out vec2 at;            // along the blade and across it
flat out vec4 lies;     // the direction it leaves in, length, bend
flat out vec4 shape;    // how far the barbs reach, thick at the start and at the end, a random number

uniform vec2 glassHalf;
uniform float glassGrain;

void main() {
  float room = max(form.y, form.z) + 1.5 * glassGrain;
  float sag = 0.5 * form.x * blade.w;
  vec2 low = vec2(-room, min(sag, 0.0) - room), high = vec2(blade.w + room, max(sag, 0.0) + room);
  at = mix(low, high, position.xy * 0.5 + 0.5);
  lies = vec4(cos(blade.z), sin(blade.z), blade.w, form.x);
  shape = vec4(form.yzw, fract(sin(dot(blade.xy, vec2(127.1, 311.7))) * 43758.5));
  gl_Position = vec4((blade.xy + mat2(lies.x, lies.y, -lies.y, lies.x) * at) / glassHalf, 0.0, 1.0);
}
