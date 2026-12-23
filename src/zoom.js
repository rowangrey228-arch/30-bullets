// Turns the scroll wheel, trackpad, swipes and keys into one number: how deep
// the camera is. 0 is the open sky, 1 the galaxy with the tool, DEEPEST a bit
// further, past the stars.
//
// As long as somebody scrolls, a guide flies ahead at an even pace, and the
// camera follows it like something heavy on a soft spring. So nobody sees the
// hard steps of a mouse wheel, and the way takes `introSeconds` with every
// mouse, whether it reports big steps or small ones.
import settings from '../settings.js';

export const DEEPEST = 1.6;
export const TOOL_READY = 0.96;    // how deep the camera is when the tool is completely there

// These are seconds of flight at the normal pace:
const NOTCH = 0.3;                 // for one notch of a mouse wheel. Four of them a second already keep the camera flying
const SCREEN = 1.4;                // for a finger that moves over the whole screen
const FLICK = 0.65;                // the most that a flick adds when the finger lifts
const LEAD = [0.16, 0.5];          // the guide is never further ahead than this, so that the camera soon stops

const WEIGHT = 7.5;                // how eagerly the camera follows. Lower is heavier
const SETTLING = 0.85;             // below 1 it comes to rest without creeping
const QUICK = [10, 40];            // from this many notches a second the flight gets faster, up to this many
const FASTEST = 1.5;               // and even the wildest spinning makes it only this much faster
const MEMORY = 0.5;                // seconds over which the notches are counted
const PAUSE = 0.22;                // seconds without movement that end one push
const NEW_START = 0.7;             // and that end a rhythm
const MAC_NOTCH = 4.000244140625;  // pixels a Mac reports for a slow notch. For faster ones it reports many times that

// Seconds of flight for every key.
const KEYS = {
  ArrowDown: 0.45, ArrowUp: -0.45, PageDown: 1.2, PageUp: -1.2, ' ': 1.2, Home: -Infinity, End: Infinity,
};

const within = (least, value, most) => Math.min(Math.max(value, least), most);

export function startZoom({ introSeconds, scrollDownDivesIn } = settings.motion) {
  // The camera flies a little behind the guide, so the guide has to be a little quicker.
  const pace = TOOL_READY / (introSeconds - (2 * SETTLING) / WEIGHT);
  let goal;       // where the guide will stop
  let guide;
  let glide;      // how fast it flies there
  let depth;      // where the camera is
  let speed;
  let busy;       // how many notches somebody has turned just now

  const reset = () => {
    [goal, guide, glide, depth, speed, busy] = [0, 0, pace, 0, 0, 0];
  };
  reset();

  const goTo = (to, quick = FASTEST) => {
    goal = within(0, to, DEEPEST);
    glide = pace * quick;
  };

  /** How far ahead the guide still is on this way, in seconds. Turning round drops what was left of the old way. */
  const left = (way) => Math.max(((goal - guide) * way) / pace, 0);

  /** Somebody scrolls: the guide flies on for some more seconds, but never further ahead than it gets in `most` seconds. */
  const push = (seconds, most) => {
    const way = Math.sign(seconds);
    busy += Math.abs(seconds) / NOTCH;
    const wild = within(0, (busy / MEMORY - QUICK[0]) / (QUICK[1] - QUICK[0]), 1);
    const quick = 1 + (FASTEST - 1) * wild;
    const before = left(way);
    const ahead = Math.max(before, Math.min(before + Math.abs(seconds), most * quick));
    goTo(guide + way * ahead * pace, Math.min(quick, ahead / most));
  };

  /** A key: every press adds its own part, but holding one down only keeps the camera flying. */
  const press = (seconds, isHeld) => {
    const way = Math.sign(seconds);
    const before = isHeld ? 0 : left(way);
    goTo(guide + (way * before + seconds) * pace, Math.abs(seconds) < 1 ? 1 : FASTEST);
  };

  /** Moves the camera while the guide keeps its speed. The spring is solved exactly, so slow frames can't make it jump. */
  const follow = (guideSpeed, seconds) => {
    const behind = (2 * SETTLING * guideSpeed) / WEIGHT;
    const fade = Math.exp(-SETTLING * WEIGHT * seconds);
    const swing = WEIGHT * Math.sqrt(1 - SETTLING ** 2);
    const off = depth - guide + behind;
    const turn = (speed - guideSpeed + SETTLING * WEIGHT * off) / swing;
    const c = Math.cos(swing * seconds) * fade;
    const s = Math.sin(swing * seconds) * fade;
    guide += guideSpeed * seconds;
    depth = guide - behind + off * c + turn * s;
    speed = guideSpeed + (turn * swing - SETTLING * WEIGHT * off) * c - (off * swing + SETTLING * WEIGHT * turn) * s;
  };

  /** Whether the tool is completely there and stays. On the way, everything moves the camera, and no list scrolls. */
  const arrived = () => Math.min(depth, goal) >= TOOL_READY;

  const listening = new AbortController();
  const { signal } = listening;
  const way = scrollDownDivesIn ? 1 : -1;
  listenToWheel((seconds, most) => push(seconds * way, most), arrived, signal);
  listenToTouch((seconds, most) => push(seconds * way, most), arrived, signal);
  listenToKeys(press, arrived, signal);

  return {
    goTo,
    get depth() { return within(0, depth, DEEPEST); },
    get target() { return goal; },
    get arrived() { return arrived(); },

    /** Moves the camera for one frame. */
    step(seconds) {
      const way = Math.sign(goal - guide);
      const flying = Math.min(Math.abs(goal - guide) / glide, seconds);
      follow(way * glide, flying);
      if (flying < seconds) {
        guide = goal;
        follow(0, seconds - flying);
      }
      busy *= Math.exp(-seconds / MEMORY);
      return this.depth;
    },

    /** Jumps back to the sky, for a new visit. */
    reset,

    /** Gives the wheel, the fingers and the keys back to the browser. */
    stop: () => listening.abort(),
  };
}

/** The list or text box under the pointer that can still scroll this way. */
function scrollerAt(element, down) {
  for (let box = element; box && box !== document.body; box = box.parentElement) {
    const room = box.scrollHeight - box.clientHeight;
    if (room > 1 && /auto|scroll/.test(getComputedStyle(box).overflowY)) {
      if (down ? box.scrollTop < room - 1 : box.scrollTop > 1) return box;
    }
  }
  return null;
}

function listenToWheel(push, arrived, signal) {
  let owner = null;
  let last = -Infinity;
  let rhythm = 0;       // a bit more than the longest gap between two movements lately
  window.addEventListener('wheel', (event) => {
    // Firefox tells lines and pixels apart only if it is asked for this first.
    const { deltaMode } = event;
    // Ctrl and pinch belong to the browser, sideways movement to nobody.
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
    const gap = (event.timeStamp - last) / 1000;
    last = event.timeStamp;
    if (gap > PAUSE) owner = null;

    // In the tool, a list scrolls first. The push that moved it ends with it, so
    // one long swipe can't throw the visitor out of the galaxy.
    if (owner !== 'camera' && arrived() && scrollerAt(event.target, event.deltaY > 0)) {
      owner = 'list';
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (owner === 'list') return;
    owner = 'camera';

    // A finger turns a wheel in strokes, with pauses in between. The guide flies on until the next one is due.
    rhythm = gap > NEW_START ? LEAD[1] : Math.max(gap * 1.2, rhythm - gap * 0.08);
    push(notches(deltaMode, event.deltaY) * NOTCH, within(LEAD[0], rhythm, LEAD[1]));
  }, { passive: false, signal });
}

/**
 * How far a wheel was turned. For one notch, most browsers report 100 or 120
 * pixels, and Firefox 3 lines. Trackpads and fine wheels send many small steps.
 */
function notches(deltaMode, deltaY) {
  const size = Math.abs(deltaY);
  const isNotch = deltaMode > 0 || size % MAC_NOTCH === 0;
  return Math.sign(deltaY) * Math.max(size / [100, 3, 1][deltaMode], isNotch ? 1 : 0);
}

function listenToTouch(push, arrived, signal) {
  let touch = null;
  window.addEventListener('touchstart', (event) => {
    const [finger] = event.touches;
    touch = event.touches.length === 1
      ? { from: finger.clientY, y: finger.clientY, time: event.timeStamp, inTool: arrived(), target: event.target, owner: null, speed: 0 }
      : null;
  }, { passive: true, signal });

  // Counted in screens, so that a swipe does the same on every phone.
  window.addEventListener('touchmove', (event) => {
    if (!touch || event.touches.length > 1) return;
    const { clientY } = event.touches[0];
    if (!touch.owner) {
      if (Math.abs(clientY - touch.from) < 8) return;
      touch.owner = touch.inTool && scrollerAt(touch.target, clientY < touch.from) ? 'list' : 'camera';
      touch.y = clientY;
    }
    const moved = (touch.y - clientY) / window.innerHeight;
    const seconds = Math.max(event.timeStamp - touch.time, 1) / 1000;
    touch.speed = touch.speed * 0.6 + (moved / seconds) * 0.4;
    touch.y = clientY;
    touch.time = event.timeStamp;
    if (touch.owner === 'camera' && moved) push(moved * SCREEN, LEAD[0]);
  }, { passive: true, signal });

  const end = (event) => {
    // A flick carries on a little after the finger lifts.
    if (touch?.owner === 'camera' && touch.speed && event.timeStamp - touch.time < 80) push(touch.speed * 0.26 * SCREEN, FLICK);
    touch = null;
  };
  window.addEventListener('touchend', end, { passive: true, signal });
  window.addEventListener('touchcancel', end, { passive: true, signal });
}

function listenToKeys(press, arrived, signal) {
  let owner = null;
  window.addEventListener('keydown', (event) => {
    const seconds = KEYS[event.key];
    if (!seconds || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const focused = document.activeElement;
    // In a text box, keys write. On a button, the space bar presses it.
    if (focused.matches('textarea, input:not([type="file"])')) return;
    if (event.key === ' ' && focused.matches('button, a, input')) return;
    const way = event.key === ' ' && event.shiftKey ? -seconds : seconds;
    if (!event.repeat) owner = null;
    if (owner !== 'camera' && arrived() && scrollerAt(focused, way > 0)) {
      owner = 'list';
      return;
    }
    event.preventDefault();
    if (owner === 'list') return;
    owner = 'camera';
    press(way, event.repeat);
  }, { signal });
}
