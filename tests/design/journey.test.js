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

/** Opens the page. Nothing of the scene is there yet. */
async function visit(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'warn', () => {});
  for (const id of ['scene', 'title-card', 'tool']) elements[id] = element();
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
  const visitor = { failures: 0, drawn, ...elements };
  startJourney({ onFail: () => { visitor.failures += 1; } });
  let now = performance.now();
  return Object.assign(visitor, {
    wait: async (seconds) => { t.mock.timers.tick(seconds * 1000); await aMoment(); },
    fileArrives: async () => { pretend.arrives.done(); await aMoment(); },
    sceneIsReady: async () => { ready.done(scene); await aMoment(); },
    look: (seconds) => {
      for (const end = now + seconds * 1000; now < end;) {
        now += 1000 / 60;
        const waiting = frames;
        frames = [];
        for (const frame of waiting) frame(now);
      }
    },
  });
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
