// Joins the zoom, the 3D scene and the page: the title over the sky, and the
// tool that appears with the galaxy.
import { startZoom } from './zoom.js';

const find = (id) => document.getElementById(id);
const between = (from, to, x) => {
  const share = Math.min(Math.max((x - from) / (to - from), 0), 1);
  return share * share * (3 - 2 * share);
};

export async function startJourney(giveUp) {
  const zoom = startZoom();
  const canvas = find('scene');
  const title = find('title-card');
  const tool = find('tool');
  showPage(0);

  let scene;
  const stop = () => {
    zoom.stop();
    scene = null;
    title.classList.remove('away', 'in-3d');
    tool.classList.remove('away');
    giveUp();
  };
  try {
    const { startScene } = await import('./scene/index.js');
    const titleStyle = await styleOf(title.querySelector('h1'));
    scene = await startScene(canvas, {
      noise: 128, galaxy: 2048, cloudPixels: 170000, cloudSteps: 72, sunSteps: 5, pixelRatio: 2, stars: 40000,
    }, titleStyle);
  } catch (error) {
    console.warn('The 3D background could not start.', error);
    return stop();
  }
  canvas.addEventListener('webglcontextlost', stop);
  title.style.setProperty('--title-top', scene.titleTop);
  title.classList.add('in-3d');
  fitToKeyboard(tool);

  const cursor = { x: 9, y: 9 };
  let push = 0;
  let touching = false;
  const pointAt = ({ clientX, clientY }) => {
    cursor.x = ((clientX / innerWidth) * 2 - 1) * (innerWidth / innerHeight);
    cursor.y = 1 - (clientY / innerHeight) * 2;
    touching = true;
  };
  window.addEventListener('pointermove', (event) => { if (event.pointerType !== 'touch') pointAt(event); });
  document.addEventListener('pointerleave', () => { touching = false; });
  window.addEventListener('touchstart', (event) => pointAt(event.touches[0]), { passive: true });
  window.addEventListener('touchmove', (event) => pointAt(event.touches[0]), { passive: true });
  window.addEventListener('touchend', () => { touching = false; }, { passive: true });

  let stream = 0;
  let travel = 0;
  let time = 0;
  let before = performance.now();
  let resized = false;
  window.addEventListener('resize', () => { resized = true; });
  tool.addEventListener('focusin', () => { if (zoom.target < 0.95) zoom.goTo(1); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) zoom.reset(); });

  function frame(now) {
    if (!scene) return;
    const seconds = Math.min((now - before) / 1000, 0.25);
    before = now;
    time += seconds;
    if (resized) {
      resized = false;
      scene.resize();
      title.style.setProperty('--title-top', scene.titleTop);
    }
    const depth = zoom.step(seconds);
    const eager = 1 - Math.exp(-seconds * 3);
    push += ((touching ? 1 : 0) - push) * eager;
    stream += ((document.documentElement.dataset.tool === 'working' ? 1 : 0) - stream) * (1 - Math.exp(-seconds * 1.2));
    travel += stream * seconds * 1.6;
    showPage(depth);
    scene.draw({ depth, travel: travel + depth * 5, time, seconds, cursor, push });
    canvas.classList.add('ready');
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function showPage(depth) {
    const gone = between(0.03, 0.17, depth);
    title.style.setProperty('--gone', gone);
    title.classList.toggle('away', gone >= 1);
    const here = between(0.76, 0.96, depth);
    tool.style.setProperty('--here', here);
    const away = here <= 0;
    if (away && !tool.classList.contains('away') && tool.contains(document.activeElement) && zoom.target < 0.7) {
      document.activeElement.blur();
    }
    tool.classList.toggle('away', away);
  }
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
