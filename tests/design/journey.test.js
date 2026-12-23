// The page around the flight: what happens while the 3D scene is on its way, and when it never comes.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// A pretend scene takes the place of the real one, which needs a graphics card.
// Its file arrives when `arrives` is done, and it is ready to draw when `ready` is.
let visits = 0;
registerHooks({
  resolve: (name, context, next) => (name === './scene/index.js' ? { url: `pretend:${visits}`, shortCircuit: true } : next(name, context)),
  load: (url, context, next) => (url.startsWith('pretend:')
    ? { format: 'module', source: 'await pretend.arrives; export const startScene = () => pretend.startScene();', shortCircuit: true }
    : next(url, context)),
});

// ── The pretend browser. ──

function element() {
  const classes = new Set();
  return Object.assign(new EventTarget(), {
    style: { setProperty(name, value) { this[name] = value; } },
    classList: {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); },
      contains: (name) => classes.has(name),
    },
    contains: () => false,
    querySelector: () => element(),
    textContent: '30 Bullets',
    dataset: {},
  });
}

const elements = {};
globalThis.window = Object.assign(new EventTarget(), { innerHeight: 800 });
globalThis.document = {
  documentElement: element(),
  activeElement: element(),
  createElement: () => ({ getContext: () => null }),
  getElementById: (id) => elements[id],
};
globalThis.getComputedStyle = () => ({ fontFamily: 'sans-serif', fontWeight: '700' });
globalThis.matchMedia = () => ({ matches: false });
globalThis.location = { search: '' };
globalThis.screen = { width: 1280, height: 800 };

const promise = () => { let done; return Object.assign(new Promise((resolve) => { done = resolve; }), { done: (value) => done(value) }); };
const aMoment = () => new Promise((done) => { setImmediate(done); });

/** Opens the page. Nothing of the scene is there yet. `typing` is for somebody who has started before the page has. */
async function visit(t, { typing = false } = {}) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  for (const id of ['scene', 'title-card', 'tool']) elements[id] = element();
  const nowhere = element();
  let inView = false;
  const box = Object.assign(element(), {
    blur: () => { document.activeElement = nowhere; },
    scrollIntoView: () => { inView = true; },
  });
  elements.tool.contains = (focused) => focused === box;
  document.activeElement = typing ? box : nowhere;
  let frames = [];
  globalThis.requestAnimationFrame = (frame) => frames.push(frame);

  const drawn = [];
  const ready = promise();
  globalThis.pretend = {
    arrives: promise(),
    startScene: () => { pretend.started = true; return ready; },
  };
  const scene = { cloudy: false, resize() {}, setLevel() {}, draw: ({ depth }) => drawn.push(depth) };

  // Every visit gets its own copy of the page, as in a browser.
  visits += 1;
  const { startJourney } = await import(`../../src/journey.js?visit=${visits}`);
  let failures = 0;
  startJourney({ onFail: () => { failures += 1; } });
  let now = performance.now();
  return {
    ...elements,
    drawn,
    get failures() { return failures; },
    get typing() { return document.activeElement === box; },
    get boxWasBroughtIntoView() { return inView; },
    get toolIsVisible() { return elements.tool.style['--here'] === 1; },
    pressTab: () => {
      document.activeElement = box;
      elements.tool.dispatchEvent(new Event('focusin'));
    },
    scroll: (deltaY) => window.dispatchEvent(Object.assign(new Event('wheel'), { deltaX: 0, deltaY, deltaMode: 0 })),
    fileArrives: async () => { pretend.arrives.done(); await aMoment(); },
    sceneIsReady: async () => { ready.done(scene); await aMoment(); },

    /** Some seconds go by, without and with new frames on the screen. */
    wait: async (seconds) => { t.mock.timers.tick(seconds * 1000); await aMoment(); },
    look: (seconds) => {
      for (const end = now + seconds * 1000; now < end;) {
        now += 1000 / 60;
        const waiting = frames;
        frames = [];
        for (const frame of waiting) frame(now);
      }
    },
  };
}

// ── What has to happen. ──

test('a scene that arrives and gets ready is drawn, however long the graphics card takes', async (t) => {
  const page = await visit(t);
  await page.wait(5);
  await page.fileArrives();
  await page.wait(60);
  assert.equal(page.failures, 0);
  await page.sceneIsReady();
  page.look(0.5);
  assert.ok(page.drawn.length > 20);
  assert.ok(page.scene.classList.contains('ready'));
});

test('a scene whose file never arrives gives way to the still page, once and for good', async (t) => {
  const page = await visit(t);
  await page.wait(11.9);
  assert.equal(page.failures, 0);
  await page.wait(0.2);
  assert.equal(page.failures, 1);

  await page.fileArrives();
  page.look(1);
  assert.equal(pretend.started, undefined, 'it came too late, but was started');
  assert.equal(page.failures, 1);
  assert.ok(!page.boxWasBroughtIntoView, 'nobody was typing, so the still page starts at its top');
});

test('who is typing when the still page takes over goes on seeing the box', async (t) => {
  const page = await visit(t);
  page.pressTab();
  await page.wait(12.1);
  assert.equal(page.failures, 1);
  assert.ok(page.typing && page.boxWasBroughtIntoView);
});

test('losing the graphics card gives way to the still page, also while the scene gets ready', async (t) => {
  const page = await visit(t);
  await page.fileArrives();
  page.scene.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(page.failures, 1);
  await page.sceneIsReady();
  page.look(1);
  assert.equal(page.drawn.length, 0);
  assert.ok(!page.scene.classList.contains('ready'));
  assert.equal(page.failures, 1);
});

test('the Tab key brings the tool at once, even if the sky isn\'t ready', async (t) => {
  const page = await visit(t);
  page.look(1);
  assert.equal(page.tool.style['--here'], 0, 'nothing moves by itself');
  page.pressTab();
  page.look(2.5);
  assert.ok(page.toolIsVisible && page.typing);
  assert.ok(page.tool.classList.contains('ready') && !page.tool.classList.contains('away'));

  await page.fileArrives();
  await page.sceneIsReady();
  page.look(0.1);
  assert.ok(page.drawn[0] > 0.96, 'the sky joins in where the visitor is by then');
});

test('scrolling before the sky is ready doesn\'t skip it', async (t) => {
  const page = await visit(t);
  for (let i = 0; i < 40; i += 1) { page.scroll(100); page.look(0.1); }
  await page.fileArrives();
  await page.sceneIsReady();
  page.look(4);
  assert.equal(page.drawn[0], 0);
  assert.ok(Math.max(...page.drawn) < 0.3, `it flew on to ${Math.max(...page.drawn).toFixed(2)}`);
});

test('whoever turns back before the tool has appeared isn\'t left in a box that can\'t be seen', async (t) => {
  const page = await visit(t);
  page.pressTab();
  page.look(0.6);
  assert.ok(page.typing);
  page.scroll(-100);
  page.look(0.1);
  assert.ok(!page.typing);
});

test('who is typing already when the page starts keeps the box', async (t) => {
  const page = await visit(t, { typing: true });
  page.look(2.5);
  assert.ok(page.toolIsVisible && page.typing);
});

test('coming back with the Back button starts in the sky, and nothing invisible is chosen', async (t) => {
  const page = await visit(t);
  await page.fileArrives();
  await page.sceneIsReady();
  page.pressTab();
  page.look(3);
  assert.ok(page.toolIsVisible);
  window.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
  page.look(0.1);
  assert.equal(page.drawn.at(-1), 0);
  assert.ok(!page.typing);
});

test('a font that is missing or never arrives doesn\'t hold up the sign', async (t) => {
  const { Title } = await import('../../src/scene/title.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sign = { name: { text: 'A', font: '700 SIZE "Title"' }, styleOfLine: () => ({ text: 'b', font: '600 SIZE "Line"' }) };
  const prepare = (load) => {
    document.fonts = { load };
    const state = { done: false };
    Title.prototype.prepare.call(sign).then(() => { state.done = true; });
    return state;
  };

  const missing = prepare(async () => { throw new Error('404'); });
  await aMoment();
  assert.ok(missing.done);

  const asked = [];
  const hanging = prepare((font) => { asked.push(font); return new Promise(() => {}); });
  await aMoment();
  assert.deepEqual(asked, ['700 100px "Title"', '600 100px "Line"']);
  assert.ok(!hanging.done);
  t.mock.timers.tick(4000);
  await aMoment();
  assert.ok(hanging.done);
});
