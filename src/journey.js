// Joins the zoom, the 3D scene and the page: the title over the sky, and the
// tool that appears with the galaxy.
import { device } from './device.js';
import { guessLevel, levels, watchSpeed } from './quality.js';
import { startZoom, TOOL_READY } from './zoom.js';

const TITLE_GONE = [0.03, 0.17];        // from where to where the words over the sky fade out
const TOOL_HERE = [0.76, TOOL_READY];   // and the tool fades in

const page = document.documentElement;
const find = (id) => document.getElementById(id);

/** `onFail` is called when the 3D stops working, now or later. */
export async function startJourney({ onFail }) {
  const zoom = startZoom();
  const canvas = find('scene');
  const title = find('title-card');
  const tool = find('tool');
  let scene = null;
  showPage(0);

  const fail = (error) => {
    console.warn('The 3D background stopped.', error);
    zoom.stop();
    scene = null;
    canvas.classList.remove('ready');
    title.classList.remove('away', 'in-3d');
    tool.classList.remove('away');
    onFail();
  };

  const speed = watchSpeed(device.pinned
    ? { start: levels.findIndex(({ name }) => name === device.pinned) }
    : guessLevel(device.card, device.isPhone));
  try {
    const [{ startScene }, titleStyle] = await Promise.all([
      import('./scene/index.js'),
      styleOf(title.querySelector('h1')),
    ]);
    scene = await startScene(canvas, { level: levels[speed.level], titleStyle });
  } catch (error) {
    return fail(error);
  }
  canvas.addEventListener('webglcontextlost', () => fail('The graphics card was taken away.'));
  title.style.setProperty('--title-top', scene.titleTop);
  title.classList.add('in-3d');
  fitToKeyboard(tool);

  const cursor = followCursor();
  let push = 0;
  let stream = 0;
  let travel = 0;
  let time = 0;
  let before = performance.now();
  let resized = false;
  let level = speed.level;
  window.addEventListener('resize', () => { resized = true; });
  tool.addEventListener('focusin', () => { if (zoom.target < 0.95) zoom.goTo(1); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) zoom.reset(); });

  function frame(now) {
    if (!scene) return;
    const ms = now - before;
    const seconds = Math.min(ms / 1000, 0.25);
    before = now;
    time += seconds;

    const depth = zoom.step(seconds);
    push += ((cursor.active ? 1 : 0) - push) * (1 - Math.exp(-seconds * 3));
    stream += ((page.dataset.tool === 'working' ? 1 : 0) - stream) * (1 - Math.exp(-seconds * 1.2));
    travel += stream * seconds * 1.6;
    showPage(depth);

    try {
      if (resized) {
        resized = false;
        scene.resize();
        title.style.setProperty('--title-top', scene.titleTop);
      }
      if (!device.pinned && speed.frame(ms, scene.cloudy) !== level) {
        level = speed.level;
        scene.setLevel(levels[level]);
      }
      scene.draw({ depth, travel: travel + depth * 5, time, seconds, cursor, push });
    } catch (error) {
      fail(error);
      return;
    }
    canvas.classList.add('ready');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function showPage(depth) {
    const gone = between(...TITLE_GONE, depth);
    title.style.setProperty('--gone', gone);
    title.classList.toggle('away', gone >= 1);
    const here = between(...TOOL_HERE, depth);
    tool.style.setProperty('--here', here);
    const away = here <= 0;
    // Nobody should type into something that has just disappeared.
    if (away && !tool.classList.contains('away') && tool.contains(document.activeElement) && zoom.target < depth) {
      document.activeElement.blur();
    }
    tool.classList.toggle('away', away);
    tool.classList.toggle('ready', zoom.arrived);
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

/** What the 3D title needs to know about the title of the page, once its font has arrived. */
async function styleOf(heading) {
  const { fontFamily, fontWeight } = getComputedStyle(heading);
  const text = heading.textContent.toUpperCase();
  const font = `${fontWeight} SIZE ${fontFamily}`;
  await document.fonts.load(font.replace('SIZE', '100px'), text);
  return { text, font };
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
