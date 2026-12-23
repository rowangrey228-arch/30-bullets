// Turns the scroll wheel, trackpad, swipes and keys into one number: how deep
// the camera is. 0 is the open sky, 1 the galaxy with the tool, DEEPEST a bit
// further, past the stars. The camera follows on a soft spring.
import settings from '../settings.js';

export const DEEPEST = 1.6;

const STEADY = 1000;       // pixels of wheel movement in one second of steady scrolling
const SCREEN = 620;        // what a swipe over the whole screen counts, and a wheel that reports whole pages
const PAUSE = 220;         // milliseconds without movement that end one push
const STIFFNESS = 5;       // how eagerly the camera follows
const { introSeconds, scrollDownDivesIn } = settings.motion;
const FASTEST = 1.8 / introSeconds;   // most of the journey it may cover in a second
const DIRECTION = scrollDownDivesIn ? 1 : -1;

const KEYS = {
  ArrowDown: 0.08, ArrowUp: -0.08, PageDown: 0.4, PageUp: -0.4, ' ': 0.4, Home: -9, End: 9,
};

export function startZoom() {
  let target = 0;
  let depth = 0;
  let speed = 0;

  const goTo = (goal) => { target = Math.min(Math.max(goal, 0), DEEPEST); };
  const push = (pixels) => goTo(target + (DIRECTION * pixels) / (STEADY * introSeconds));

  const listening = new AbortController();
  const { signal } = listening;
  listenToWheel(push, signal);
  listenToTouch(push, signal);
  listenToKeys((share) => goTo(target + share), signal);

  return {
    goTo,
    get depth() { return depth; },
    get target() { return target; },

    /** Moves the camera for one frame. The spring is solved exactly, so slow frames can't make it jump. */
    step(seconds) {
      const reach = (2 * FASTEST) / STIFFNESS;
      const goal = depth + Math.min(Math.max(target - depth, -reach), reach);
      const off = depth - goal;
      const pull = speed + STIFFNESS * off;
      const fade = Math.exp(-STIFFNESS * seconds);
      depth = goal + (off + pull * seconds) * fade;
      speed = (speed - STIFFNESS * pull * seconds) * fade;
      return depth;
    },

    /** Jumps back to the sky, for a new visit. */
    reset() {
      target = 0;
      depth = 0;
      speed = 0;
    },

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

function listenToWheel(push, signal) {
  let owner = null;
  let last = 0;
  window.addEventListener('wheel', (event) => {
    // Ctrl and pinch belong to the browser, sideways movement to nobody.
    if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
    if (event.timeStamp - last > PAUSE) owner = null;
    last = event.timeStamp;

    // A list scrolls first. The push that moved it ends with it, so one long
    // swipe can't throw the visitor out of the galaxy.
    if (owner !== 'camera' && scrollerAt(event.target, event.deltaY > 0)) {
      owner = 'list';
      return;
    }
    if (event.cancelable) event.preventDefault();
    if (owner === 'list') return;
    owner = 'camera';
    // Mice report lines or big steps, trackpads many small ones.
    const pixels = event.deltaY * [1, 33, SCREEN][event.deltaMode];
    push(Math.min(Math.max(pixels, -140), 140));
  }, { passive: false, signal });
}

function listenToTouch(push, signal) {
  let touch = null;
  window.addEventListener('touchstart', (event) => {
    const [finger] = event.touches;
    touch = event.touches.length === 1
      ? { from: finger.clientY, y: finger.clientY, time: event.timeStamp, target: event.target, owner: null, speed: 0 }
      : null;
  }, { passive: true, signal });

  window.addEventListener('touchmove', (event) => {
    if (!touch || event.touches.length > 1) return;
    const { clientY } = event.touches[0];
    if (!touch.owner) {
      if (Math.abs(clientY - touch.from) < 8) return;
      touch.owner = scrollerAt(touch.target, clientY < touch.from) ? 'list' : 'camera';
      touch.y = clientY;
    }
    const moved = touch.y - clientY;
    const time = Math.max(event.timeStamp - touch.time, 1);
    touch.speed = touch.speed * 0.6 + (moved / time) * 0.4;
    touch.y = clientY;
    touch.time = event.timeStamp;
    if (touch.owner === 'camera') push(moved * fingerScale());
  }, { passive: true, signal });

  const end = (event) => {
    // A flick carries on a little after the finger lifts.
    if (touch?.owner === 'camera' && event.timeStamp - touch.time < 80) push(touch.speed * 260 * fingerScale());
    touch = null;
  };
  window.addEventListener('touchend', end, { passive: true, signal });
  window.addEventListener('touchcancel', end, { passive: true, signal });
}

/** A swipe over the whole screen counts as one screen, on every phone. */
function fingerScale() {
  return (SCREEN * 1.25) / window.innerHeight;
}

function listenToKeys(move, signal) {
  let owner = null;
  window.addEventListener('keydown', (event) => {
    const share = KEYS[event.key];
    if (!share || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const focused = document.activeElement;
    if (focused.matches('textarea, input')) return;
    if (event.key === ' ' && focused.matches('button, a, label')) return;
    const way = event.key === ' ' && event.shiftKey ? -share : share;
    if (!event.repeat) owner = null;
    if (owner !== 'camera' && scrollerAt(focused, way > 0)) {
      owner = 'list';
      return;
    }
    event.preventDefault();
    if (owner === 'list') return;
    owner = 'camera';
    move(way);
  }, { signal });
}
