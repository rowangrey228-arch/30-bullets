// One patch of bright dust that a crater threw out. Thousands of them in rows make its rays.
precision highp float;

in vec2 at;
flat in vec4 middle;   // its middle on a ball of radius 1, and half its length
flat in vec4 kind;     // the direction it points to, half its width, and how bright it is
out vec4 ground;

void main() {
  float front = 1.0 - dot(at, at);
  if (front <= 0.0) discard;
  vec3 away = vec3(at, sqrt(front)) - middle.xyz;
  vec3 east = normalize(vec3(middle.z, 0.0, -middle.x));
  vec3 along = east * kind.x + cross(middle.xyz, east) * kind.y;
  float far = length(vec2(dot(away, along) / middle.w, dot(away, cross(middle.xyz, along)) / kind.z));
  ground = vec4(0.0, 0.0, 0.0, kind.w * exp(-2.0 * far * far) * (1.0 - smoothstep(1.2, REACH, far)));
}
