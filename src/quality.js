// How finely the scene is drawn. The first guess comes from the name of the
// graphics card. After that the real speed decides: a device that can't keep up
// gets a simpler picture, and one with time to spare gets a finer one.
export const levels = [
  { name: 'low', cloudRays: 34000, cloudPixels: 0.35e6, cloudSteps: 64, pixels: 1.1e6, stars: 0.4 },
  { name: 'medium', cloudRays: 80000, cloudPixels: 0.75e6, cloudSteps: 84, pixels: 2.4e6, stars: 0.7 },
  { name: 'high', cloudRays: 170000, cloudPixels: 1.4e6, cloudSteps: 100, pixels: 5.5e6, stars: 1 },
];

const WINDOW = 36;       // frames that are judged together,
const LONGEST = 900;     // or fewer, once they have taken this many milliseconds together,
const FEWEST = 5;        // but at least this many
const REST = 8;          // frames that don't count after a change
const SLOW = 21;         // milliseconds a frame may take: a little under 50 a second
const FAST = 17.6;       // quick enough to try something finer
const PACED = 45;        // up to here a device may be slow on purpose, to save power
const PAUSE = 250;       // one frame this long is a hidden tab, or the computer doing something else,
const PAUSES = 3;        // but this many in a row mean that the picture is far too much for the device
const GOOD = 2;          // quick windows in a row before something finer is tried,
const GOOD_AGAIN = 12;   // and before something is tried again that was too slow once

/** Which level to start with, and the finest one to try. */
export function guessLevel(card, isPhone) {
  if (isPhone) return { start: /apple|adreno \(tm\) (7[3-9]|8)|immortalis|mali-g(71[05]|72|925)|xclipse/i.test(card) ? 1 : 0, finest: 1 };
  if (/nvidia|geforce|rtx|radeon (rx|pro)|apple|intel\(r\) arc/i.test(card)) return { start: 2, finest: 2 };
  return { start: 1, finest: 2 };
}

/**
 * Call `frame` with the length of every frame, and with whether all the clouds are in view.
 * Only then a quick frame says that a finer picture is possible. It answers with the level to use.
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
  let pauses = 0;
  let cloudy = true;
  let trial = null;       // what we just changed, until we know whether it helped
  let patience = 0;       // windows to wait before going down again,
  let wait = 20;          // longer each time that going down didn't help
  const tooSlow = new Set();

  const change = (to, time) => {
    trial = { from: level, time };
    level = to;
    times = [];
    rest = REST;
    good = 0;
    pauses = 0;
  };

  return {
    get level() { return level; },

    frame(ms, allInView = true) {
      if (allInView !== cloudy) {
        // Mist and space are drawn much quicker than the clouds, so they are never judged together.
        cloudy = allInView;
        times = [];
        good = 0;
      }
      pauses = ms > PAUSE ? pauses + 1 : 0;
      if (pauses >= PAUSES && level > 0) change(0, ms);
      if (pauses > 0) return level;
      if (rest > 0) {
        rest -= Math.max(1, ms / 40);    // slow devices needn't wait for all of them
        return level;
      }
      times.push(ms);
      const enough = times.length >= FEWEST && times.reduce((sum, each) => sum + each) > LONGEST;
      if (times.length < WINDOW && !enough) return level;

      const time = middle(times);
      // Whether a finer picture is too much, only the clouds can tell.
      const before = cloudy || trial?.from > level ? trial : null;
      if (before) trial = null;
      times = [];
      patience -= 1;
      if (before && level > before.from && time > SLOW) {
        // The finer picture was too much. Go back and never try it again.
        limit = before.from;
        change(before.from, time);
        trial = null;
        return level;
      }
      if (before && level < before.from) {
        if (time > before.time * 0.9 && time > SLOW && time < PACED) {
          // The simpler picture didn't help, so something else sets the pace.
          change(before.from, time);
          trial = null;
          patience = wait;
          wait *= 2;
          return level;
        }
        // It did help. Some pictures are only too slow in the middle of the flight, so the
        // finer one gets a second chance, but no third. Otherwise every flight would stutter.
        if (tooSlow.has(before.from)) limit = Math.min(limit, before.from - 1);
        tooSlow.add(before.from);
      }
      if (time > SLOW) {
        good = 0;
        // Each level takes about half the time of the next. So a very slow picture goes down two at once.
        if (level > 0 && patience <= 0) change(Math.max(level - (time > SLOW * 2 ? 2 : 1), 0), time);
      } else if (time < FAST && cloudy) {
        good += 1;
        if (level < limit && good >= (tooSlow.has(level + 1) ? GOOD_AGAIN : GOOD)) change(level + 1, time);
      }
      return level;
    },
  };
}

function middle(times) {
  return [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
}
