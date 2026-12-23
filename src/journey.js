// Joins the zoom, the 3D scene and the page: the title over the sky, and the
// tool that appears with the galaxy.
import { device } from './device.js';
import { guessLevel, levels, watchSpeed } from './quality.js';
import { startZoom, TOOL_READY } from './zoom.js';

const TITLE_GONE = [0.03, 0.17];        // from where to where the words over the sky fade out
const TOOL_HERE = [0.76, TOOL_READY];   // and the tool fades in
const PATIENCE = 12;                    // seconds to wait for the file of the 3D scene. Then the page does without it

const page = document.documentElement;
const find = (id) => document.getElementById(id);

/** `onFail` is called when the 3D doesn't come or stops working, now or later. */
export async function startJourney({ onFail }) {
  const zoom = startZoom();
  const canvas = find('scene');
  const title = find('title-card');
  const tool = find('tool');
  const cursor = followCursor();
  const speed = watchSpeed(device.pinned
    ? { start: levels.findIndex(({ name }) => name === device.pinned) }
    : guessLevel(device.card, device.isPhone));
  let level = speed.level;
  let scene = null;
  let flying = false;
  let failed = false;
  let resized = false;
  let before = null;
  let time = 0;
  let push = 0;
  let stream = 0;
  let travel = 0;

  fitToKeyboard(tool);
  window.addEventListener('resize', () => { resized = true; });
  window.addEventListener('pageshow', (event) => { if (event.persisted) zoom.reset(); });
  canvas.addEventListener('webglcontextlost', () => fail('The graphics card was taken away.'));
  tool.addEventListener('focusin', comeToTool);
  // On a slow line, somebody may be typing already in the plain page that comes first.
  if (tool.contains(document.activeElement)) comeToTool();
  showPage(0);

  try {
    const { startScene } = await inTime(import('./scene/index.js'), PATIENCE);
    scene = await startScene(canvas, { level: levels[level], titleStyle: styleOf(title.querySelector('h1')) });
  } catch (error) {
    return fail(error);
  }
  if (failed) return;
  title.style.setProperty('--title-top', scene.titleTop);
  title.classList.add('in-3d');
  fly();

  /** The Tab key leads into the tool. If the sky isn't ready yet, the tool comes without it. */
  function comeToTool() {
    if (zoom.target < TOOL_READY) zoom.goTo(1);
    fly();
  }

  /** Starts the flight. From then on, every frame asks for the next one. */
  function fly() {
    if (!flying) requestAnimationFrame(frame);
    flying = true;
  }

  function frame(now) {
    if (failed) return;
    const ms = now - (before ?? now);
    const seconds = Math.min(ms / 1000, 0.25);
    before = now;
    time += seconds;

    const depth = zoom.step(seconds);
    push += ((cursor.active ? 1 : 0) - push) * (1 - Math.exp(-seconds * 3));
    stream += ((page.dataset.tool === 'working' ? 1 : 0) - stream) * (1 - Math.exp(-seconds * 1.2));
    travel += stream * seconds * 1.6;
    showPage(depth);

    try {
      if (scene) draw({ depth, travel: travel + depth * 5, time, seconds, cursor, push }, ms);
    } catch (error) {
      return fail(error);
    }
    requestAnimationFrame(frame);
  }

  function draw(moment, ms) {
    if (resized) {
      resized = false;
      scene.resize();
      title.style.setProperty('--title-top', scene.titleTop);
    }
    if (!device.pinned && speed.frame(ms, scene.cloudy) !== level) {
      level = speed.level;
      scene.setLevel(levels[level]);
    }
    scene.draw(moment);
    canvas.classList.add('ready');
  }

  function showPage(depth) {
    const gone = between(...TITLE_GONE, depth);
    title.style.setProperty('--gone', gone);
    title.classList.toggle('away', gone >= 1);
    const here = between(...TOOL_HERE, depth);
    tool.style.setProperty('--here', here);
    tool.classList.toggle('away', here <= 0);
    tool.classList.toggle('ready', zoom.arrived);
    // Nobody should type into something that can't be seen, unless the camera is on its way there.
    if (here <= 0 && zoom.target < TOOL_READY && tool.contains(document.activeElement)) document.activeElement.blur();
  }

  function fail(error) {
    if (failed) return;
    failed = true;
    console.warn('The 3D background stopped.', error);
    zoom.stop();
    canvas.classList.remove('ready');
    title.classList.remove('away', 'in-3d');
    tool.classList.remove('away');
    onFail();
    // The still page has the box in another place. Whoever is typing in it has to go on seeing it.
    if (tool.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: 'center' });
  }
}

/** 0 before `from`, 1 after `to`, and a soft change in between. */
function between(from, to, x) {
  const share = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
}

/** Where the mouse or finger is, counted in half screen heights from the middle. */
function followCursor() {
  const cursor = { x: 9, y: 9, active: false };
  const pointAt = ({ clientX, clientY }) => {
    cursor.x = (clientX * 2 - innerWidth) / innerHeight;
    cursor.y = 1 - (clientY / innerHeight) * 2;
    cursor.active = true;
  };
  const leave = () => { cursor.active = false; };
  window.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') pointAt(event); });
  page.addEventListener('pointerleave', leave);
  window.addEventListener('blur', leave);
  window.addEventListener('touchstart', (event) => pointAt(event.touches[0]), { passive: true });
  window.addEventListener('touchmove', (event) => pointAt(event.touches[0]), { passive: true });
  window.addEventListener('touchend', leave, { passive: true });
  window.addEventListener('touchcancel', leave, { passive: true });
  return cursor;
}

/** Waits for something, but gives up after some seconds. */
function inTime(promise, seconds) {
  const giveUp = new Promise((_, fail) => {
    setTimeout(() => fail(new Error(`Nothing came in ${seconds} seconds.`)), seconds * 1000);
  });
  return Promise.race([promise, giveUp]);
}

/** What the 3D title needs to know about the title of the page. */
function styleOf(heading) {
  const { fontFamily, fontWeight } = getComputedStyle(heading);
  return { text: heading.textContent.toUpperCase(), font: `${fontWeight} SIZE ${fontFamily}` };
}

/** On a phone, the keyboard covers half the screen. The tool moves into the half that is left. */
function fitToKeyboard(tool) {
  const view = window.visualViewport;
  if (!view) return;
  const fit = () => {
    // Whoever has zoomed in with two fingers wants to look closer, not a smaller tool.
    const open = view.scale < 1.05 && view.height < window.innerHeight - 80;
    tool.style.setProperty('--screen', open ? `${view.height}px` : '100%');
    tool.style.setProperty('--top', open ? `${view.offsetTop}px` : '0px');
  };
  view.addEventListener('resize', fit);
  view.addEventListener('scroll', fit);
}
