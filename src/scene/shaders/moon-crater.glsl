// The ground in and around one crater, with the depths and heights that were measured on the moon.
precision highp float;

in vec2 at;
flat in vec4 middle;   // its middle on a ball of radius 1, and its radius
flat in vec4 kind;     // how deep (1 = fresh), how bright, how dark its floor, and a number for the shape of the rim
out vec4 ground;       // how steeply it rises to the east and to the north, its height, and how bright the ground is

const float KM = 1737.4;

vec2 turned(vec2 a, vec2 b) {
  return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

void main() {
  float front = 1.0 - dot(at, at);
  if (front <= 0.0) discard;
  vec3 p = vec3(at, sqrt(front));
  vec3 away = p - middle.xyz;
  float far = length(away);
  if (far > middle.w * REACH) discard;
  vec3 east = normalize(vec3(p.z, 0.0, -p.x));
  vec2 outwards = vec2(dot(away, east), dot(away, cross(p, east))) / max(far, 1e-6);

  // No rim is a perfect circle.
  vec2 twice = turned(outwards, outwards);
  vec2 thrice = turned(twice, outwards);
  float turn = kind.w * 6.283;
  float r = far / middle.w * (1.0 + 0.022 * dot(thrice, vec2(cos(turn), sin(turn))) + 0.022 * dot(turned(twice, thrice), vec2(sin(turn * 3.0), cos(turn * 3.0))));

  // The measured shapes: small ones are bowls, large ones have a flat floor and often a hill in the middle.
  float wide = 2.0 * middle.w * KM;
  float deep = min(0.2 * wide, 1.044 * pow(wide, 0.301)) * kind.x;
  float rim = min(0.037 * wide, 0.236 * pow(wide, 0.399)) * kind.x;
  float level = min(0.031 * pow(wide, 0.765), 0.187 * pow(wide, 0.249));
  float height, slope;
  if (r < 1.0) {
    float wall = clamp((r - level) / (1.0 - level), 0.0, 1.0);
    height = rim - deep + deep * pow(wall, 1.4);
    slope = deep * 1.4 * pow(wall, 0.4) * step(level, r) / (1.0 - level);
    float hill = 0.032 * pow(wide, 0.9) * kind.x * smoothstep(28.0, 45.0, wide) * step(kind.z, 0.05) * exp(-r * r / 0.016);
    height += hill;
    slope -= hill * r / 0.008;
  } else {
    float end = 1.0 - smoothstep(1.5, REACH, r);
    height = rim * pow(r, -3.2) * end;
    slope = -3.2 * rim * pow(r, -4.2) * end;
  }
  slope /= wide * 0.5;

  float bright = kind.y * (r < 1.0 ? 0.9 : exp(-(r - 1.0) * 1.8) * (1.0 - smoothstep(1.8, REACH, r)));
  // Steep walls keep their fresh, bright rock.
  bright += 0.24 * sqrt(kind.x) * smoothstep(level, 0.8, r) * (1.0 - smoothstep(0.96, 1.25, r));
  bright -= kind.z * 2.6 * (1.0 - smoothstep(level * 0.9 + 0.1, level + 0.2, r));
  ground = vec4(outwards * slope, height / KM, bright);
}
