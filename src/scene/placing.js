// Where the galaxy hangs on this screen, for the 3D scene and for the painted
// picture. Plain numbers, so that the painted one needs no 3D library.

export const LENS = 0.645;      // how much the camera sees, up and down
export const WINDING = 3.4;     // how tightly the arms are wound

/** `wide` and `high` are how much the camera sees to each side and up. */
export function placeGalaxy(wide, high) {
  // On a wide screen its middle is beside the panel, on a tall one above it.
  const landscape = wide > high;
  const tilt = landscape ? 1.08 : 1.0;
  const roll = landscape ? 0.42 : 0.5;
  const facing = [-Math.sin(roll) * Math.sin(tilt), Math.cos(roll) * Math.sin(tilt), -Math.cos(tilt)];
  // The two sides of the flat disc.
  const length = Math.hypot(facing[1], facing[2]);
  const side = [0, -facing[2] / length, facing[1] / length];
  const up = [
    facing[1] * side[2] - facing[2] * side[1],
    facing[2] * side[0] - facing[0] * side[2],
    facing[0] * side[1] - facing[1] * side[0],
  ];
  return {
    at: [wide * (landscape ? 0.50 : 0.22), high * (landscape ? 0.30 : 0.70), 1],
    size: landscape ? 0.98 : 0.86,
    side, up, facing,
  };
}

/** Random numbers that are the same on every visit. */
export function repeatable(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A spot in the disc of the galaxy, mostly in its two arms: how far out, and at which angle. */
export function spotInGalaxy(random, spread = 0.30) {
  const out = Math.min(-Math.log(1 - random() * 0.95) * spread + 0.05, 1.05);
  const arm = random() < 0.5 ? 0 : Math.PI;
  const loose = (random() + random() + random() - 1.5) * (random() < 0.75 ? 0.9 : 4);
  return { out, angle: WINDING * Math.log(out + 0.03) + arm + loose };
}
