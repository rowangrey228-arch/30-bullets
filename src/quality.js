// How finely the scene is drawn. The first guess comes from the name of the
// graphics card. After that the real speed decides: a device that can't keep up
// gets a simpler picture, and one with time to spare gets a finer one.
export const levels = [
  { name: 'low', cloudRays: 34000, cloudPixels: 0.35e6, cloudSteps: 64, pixels: 1.1e6, stars: 0.4 },
  { name: 'medium', cloudRays: 80000, cloudPixels: 0.75e6, cloudSteps: 84, pixels: 2.4e6, stars: 0.7 },
  { name: 'high', cloudRays: 170000, cloudPixels: 1.4e6, cloudSteps: 100, pixels: 5.5e6, stars: 1 },
];

const WINDOW = 36;       // frames that are judged together
const REST = 8;          // frames that don't count after a change
const SLOW = 21;         // milliseconds a frame may take: a little under 50 a second
const FAST = 17.6;       // quick enough to try something finer

/** Which level to start with, and the finest one to try. */
export function guessLevel(card, isPhone) {
  if (isPhone) return { start: /apple|adreno \(tm\) (7[3-9]|8)|immortalis|mali-g(71[05]|72|925)|xclipse/i.test(card) ? 1 : 0, finest: 1 };
  if (/nvidia|geforce|rtx|radeon (rx|pro)|apple|intel\(r\) arc/i.test(card)) return { start: 2, finest: 2 };
  return { start: 1, finest: 2 };
}

/**
 * Call `frame` with the length of every frame. It answers with the level to use.
 * A slow frame isn't always the picture's fault: some phones save power by
 * showing only 30 frames a second. So if a simpler picture is no faster, the
 * finer one comes back.
 */
export function watchSpeed({ start, finest }) {
  let level = start;
  let limit = finest;
  let times = [];
  let rest = REST;
  let good = 0;
  let trial = null;       // what we just changed, until we know whether it helped
  let patience = 0;       // windows to wait before going down again

  const change = (to) => {
    trial = { from: level, time: middle(times) };
    level = to;
    rest = REST;
    good = 0;
  };

  return {
    get level() { return level; },

    frame(ms, canGrow = true) {
      // Long gaps come from hidden tabs or from the computer doing something else.
      if (ms > 250 || rest > 0) {
        rest -= 1;
        return level;
      }
      times.push(ms);
      if (times.length < WINDOW) return level;

      const time = middle(times);
      const before = trial;
      trial = null;
      patience -= 1;
      if (before && level > before.from && time > SLOW) {
        // The finer picture was too much. Go back and never try it again.
        limit = before.from;
        change(before.from);
        trial = null;
      } else if (before && level < before.from && time > before.time * 0.9 && time > SLOW) {
        // The simpler picture didn't help, so something else sets the pace.
        change(before.from);
        trial = null;
        patience = 20;
      } else if (time > SLOW) {
        good = 0;
        if (level > 0 && patience <= 0) change(level - 1);
      } else if (time < FAST && canGrow) {
        good += 1;
        if (good >= 2 && level < limit) change(level + 1);
      }
      times = [];
      return level;
    },
  };
}

function middle(times) {
  return [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
}
