// Where a star belongs when nothing pushes it.
uniform sampler2D homes;       // x, y, z and what kind of star it is
uniform vec2 lens;
uniform vec3 galaxyAt;
uniform mat3 galaxyTurn;
uniform float galaxySize;
uniform float travel;          // how far the camera has flown past the stars
uniform vec2 sway;             // the camera leans a little towards the cursor
uniform float spin;

const float FAR = 10.0;
const float NEAR = 0.35;
const float TELESCOPE = 3.0;   // the same as in space.glsl

struct Home {
  vec2 screen;    // in half screen heights from the middle
  float depth;
  float near;     // 1 for the closest stars, close to 0 for the farthest
  float shown;    // fades stars in far away and out as they pass
};

Home homeOf(vec4 star) {
  Home home;
  vec3 at;
  if (star.w > 1.5) {
    // Another galaxy, so far away that nothing moves it.
    at = vec3(star.xy * length(lens) * 1.15, star.z);
    home.shown = 1.0;
    home.near = 0.0;
  } else if (star.w > 0.5) {
    // A star of the galaxy turns with it, and is seen through the same long lens.
    vec3 off = galaxySize * (galaxyTurn * star.xyz);
    float away = galaxyAt.z * TELESCOPE;
    at = galaxyAt + vec3((off.xy - galaxyAt.xy * off.z / galaxyAt.z) * away / (away + off.z), 0.0);
    home.shown = 1.0;
    home.near = 0.10;
  } else {
    // The others fill a cone that covers the whole screen, corners included.
    // Whoever flies past the camera starts again far away.
    float passes = max(length(star.xy), NEAR);
    float z = passes + mod(star.z - passes - travel, FAR - passes);
    float c = cos(spin), s = sin(spin);
    at = vec3(mat2(c, s, -s, c) * star.xy * length(lens) * 1.15, z);
    home.shown = smoothstep(FAR, FAR * 0.8, z) * smoothstep(NEAR, NEAR * 2.5, z);
    home.near = clamp(1.15 / z, 0.0, 1.0);
  }
  at.xy -= sway * (0.25 + home.near);
  home.depth = at.z;
  home.screen = at.xy / max(at.z, 0.01) / lens.y;
  return home;
}
