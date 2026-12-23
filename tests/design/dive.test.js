// The flight from the sky to the tool, with pretend mice, trackpads, fingers and keys.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';

globalThis.window = Object.assign(new EventTarget(), { innerHeight: 800 });
globalThis.document = { body: {}, activeElement: { matches: () => false } };
globalThis.getComputedStyle = ({ overflowY }) => ({ overflowY });
const { startZoom, TOOL_READY, DEEPEST } = await import('../../src/zoom.js');
const { cameraAt, lookAlong, WAY, WAY_TOP } = await import('../../src/scene/camera.js');
const { default: settings } = await import('../../settings.js');

// ── What visitors do. Every movement is an event with its time in milliseconds. ──

/** Not every gap is the same, but the same ones come in every run. */
function hand(seed) {
  let state = seed;
  return (middle, share) => {
    state = (state * 16807) % 2147483647;
    return middle * (1 + share * ((state / 2147483647) * 2 - 1));
  };
}

const wheel = (at, deltaY, more) => ({ type: 'wheel', at, deltaY, deltaX: 0, deltaMode: 0, ...more });
const key = (at, name, more) => ({ type: 'keydown', at, key: name, ...more });

/** One finger turns a wheel in strokes of a few notches and comes back for the next one: 6 to 12 notches a second. */
function strokes({ notches = 4, gap = 40, pause = 320, step = 100, seed = 7, ...more }, from, to) {
  const about = hand(seed);
  const list = [];
  for (let at = from; at < to; at += about(pause, 0.2)) {
    for (let i = 0; i < notches && at < to; i += 1) {
      list.push(wheel(at, typeof step === 'function' ? step(i) : step, more));
      if (i < notches - 1) at += about(gap, 0.3);
    }
  }
  return list;
}

function evenly(rate, step, from, to) {
  const list = [];
  for (let at = from; at < to; at += 1000 / rate) list.push(wheel(at, step));
  return list;
}

/** Two fingers push for a quarter of a second, then the system lets the movement run out. */
function trackpad(from, to) {
  const list = [];
  for (let start = from; start < to; start += 750) {
    for (let t = 0; t < 750; t += 1000 / 60) {
      const step = Math.round(18 * (t < 260 ? Math.sin((t / 260) * 2) : 0.9 * Math.exp(-(t - 260) / 320)));
      if (step) list.push(wheel(start + t, step));
    }
  }
  return list;
}

/** A thumb moves over almost half of the screen and lifts, again and again. */
function thumb(from, to, way = 1) {
  const list = [];
  for (let start = from; start < to; start += 780) {
    const y = (t) => window.innerHeight * (0.5 + way * (0.25 - 0.45 * (t / 260)));
    const finger = (t) => [{ clientX: 100, clientY: y(t) }];
    list.push({ type: 'touchstart', at: start, touches: finger(0) });
    for (let t = 16; t <= 260; t += 16) list.push({ type: 'touchmove', at: start + t, touches: finger(t) });
    list.push({ type: 'touchend', at: start + 262, touches: [] });
  }
  return list;
}

// A Mac makes fast notches bigger than slow ones, but a slow one is tiny.
const macSteps = (i) => [1, 3, 7, 11, 13][i] * 4.000244140625;

const visitors = {
  'strokes of 3 notches': (from, to) => strokes({ notches: 3, gap: 45, pause: 380 }, from, to),
  'strokes of 4 notches': (from, to) => strokes({}, from, to),
  'strokes of 5 notches': (from, to) => strokes({ notches: 5, gap: 32 }, from, to),
  '120 pixels for a notch': (from, to) => strokes({ step: 120 }, from, to),
  'Firefox, which counts lines': (from, to) => strokes({ step: 3, deltaMode: 1 }, from, to),
  'a normal mouse on a Mac': (from, to) => strokes({ step: macSteps }, from, to),
  'even notches, 5 a second': (from, to) => evenly(5, 100, from, to),
  'even notches, 9 a second': (from, to) => evenly(9, 100, from, to),
  'a wheel with fine steps': (from, to) => evenly(64, 12.5, from, to),
  'a trackpad': trackpad,
  'a thumb': thumb,
};

const inTheOtherDirection = (events) => events.map((event) => ({ ...event, deltaY: -event.deltaY }));

// ── The pretend browser. ──

const fps = (rate) => () => 1000 / rate;
const unevenFrames = () => { const about = hand(3); return () => (about(1, 1) > 1.6 ? 50 : about(25, 0.5)); };

/** Shows frame after frame and hands over what happened in between, like a browser. */
function fly(events, { seconds = 6, frames = fps(60), motion, zoom = startZoom({ ...settings.motion, introSeconds: 3, ...motion }) } = {}) {
  const waiting = [...events].sort((a, b) => a.at - b.at);
  const flight = [{ at: 0, depth: zoom.depth, speed: 0 }];
  while (flight.at(-1).at < seconds * 1000) {
    const { at: before, depth: from } = flight.at(-1);
    const at = before + frames();
    while (waiting[0]?.at <= at) send(waiting.shift());
    const depth = zoom.step((at - before) / 1000);
    flight.push({ at, depth, speed: (depth - from) / ((at - before) / 1000) });
  }
  zoom.stop();
  return flight;
}

function send({ type, at, ...rest }) {
  const event = new Event(type, { cancelable: true });
  Object.defineProperty(event, 'timeStamp', { value: at });
  for (const [name, value] of Object.entries(rest)) Object.defineProperty(event, name, { value });
  window.dispatchEvent(event);
  return event;
}

/** A camera that already rests somewhere. */
function zoomAt(depth) {
  const zoom = startZoom({ ...settings.motion, introSeconds: 3 });
  zoom.goTo(depth);
  for (let i = 0; i < 600; i += 1) zoom.step(1 / 60);
  return zoom;
}

const START = 100;
const reaches = (flight, depth) => (flight.find((frame) => frame.depth >= depth)?.at - START) / 1000;

/** The slowest and the fastest moment between two depths, compared with the average. */
function evenness(flight, from, to) {
  const part = flight.filter(({ depth }) => depth > Math.min(from, to) && depth < Math.max(from, to));
  const average = (part.at(-1).depth - part[0].depth) / ((part.at(-1).at - part[0].at) / 1000);
  const speeds = part.slice(1).map(({ speed }) => speed / average);
  return { slowest: Math.min(...speeds), fastest: Math.max(...speeds) };
}

/** How much the speed changes from frame to frame, at its worst, counted for one second. */
const hardest = (flight) => Math.max(...flight.slice(1).map(({ at, speed }, i) => Math.abs(speed - flight[i].speed) / ((at - flight[i].at) / 1000)));
const rests = (flight) => flight.findLast(({ speed }) => Math.abs(speed) > 0.01).at;
const PACE = TOOL_READY / 3;

// ── The length. ──

for (const [name, visitor] of Object.entries(visitors)) {
  test(`three seconds of steady scrolling reach the tool: ${name}`, () => {
    const time = reaches(fly(visitor(START, 6000)), TOOL_READY);
    assert.ok(time > 2.7 && time < 3.3, `it took ${time} seconds`);
  });

  test(`the speed stays even on the way there and back: ${name}`, () => {
    const down = fly(visitor(START, 6000));
    const { slowest, fastest } = evenness(down, 0.12, 0.9);
    assert.ok(slowest > 0.85 && fastest < 1.12, `down: ${slowest.toFixed(2)} to ${fastest.toFixed(2)}`);

    const up = fly(name === 'a thumb' ? thumb(START, 6000, -1) : inTheOtherDirection(visitor(START, 6000)), { zoom: zoomAt(1) });
    const back = evenness(up, 0.88, 0.1);
    assert.ok(back.slowest > 0.85 && back.fastest < 1.12, `up: ${back.slowest.toFixed(2)} to ${back.fastest.toFixed(2)}`);
    assert.ok(up.at(-1).depth < 0.001, 'it did not come back to the sky');
  });
}

for (const introSeconds of [1, 2, 3, 6, 12]) {
  test(`introSeconds: ${introSeconds} makes the way ${introSeconds} seconds long`, () => {
    const time = reaches(fly(strokes({}, START, 20000), { motion: { introSeconds }, seconds: 16 }), TOOL_READY);
    assert.ok(Math.abs(time - introSeconds) < introSeconds * 0.05 + 0.05, `it took ${time} seconds`);
  });
}

test('slow scrolling takes longer and stays even', () => {
  const flight = fly(evenly(3, 100, START, 8000), { seconds: 8 });
  const { slowest, fastest } = evenness(flight, 0.12, 0.9);
  assert.ok(reaches(flight, TOOL_READY) < 4);
  assert.ok(slowest > 0.85 && fastest < 1.12, `${slowest} to ${fastest}`);
});

test('whoever spins the wheel wildly still sees the clouds', () => {
  for (const rate of [30, 60, 200]) {
    const flight = fly(evenly(rate, 100, START, 4000));
    const inClouds = reaches(flight, 0.55) - reaches(flight, 0.25);
    assert.ok(reaches(flight, TOOL_READY) >= 2, `${rate} notches a second need ${reaches(flight, TOOL_READY)} seconds`);
    assert.ok(inClouds > 0.5, `only ${inClouds} seconds in the clouds`);
  }
});

// ── Smooth. ──

test('it starts softly, stops softly, and doesn\'t creep on', () => {
  for (const visitor of Object.values(visitors)) {
    const events = visitor(START, 1800);
    const flight = fly(events);
    assert.ok(hardest(flight) < PACE * 4, `the speed changes by ${hardest(flight)} a second`);
    const first = flight.find(({ at }) => at > START + 50);
    assert.ok(first.depth > 0 && first.speed < PACE * 0.3, 'it should start at once, but softly');
    const last = events.findLast(({ deltaY, touches }) => deltaY || touches?.length).at;
    assert.ok(rests(flight) - last < 1300, `it needs ${rests(flight) - last} ms to stop`);
    const deepest = Math.max(...flight.map(({ depth }) => depth));
    assert.ok(deepest - flight.at(-1).depth < 0.002, 'it swings back');
  }
});

test('turning round works at once, without a jerk', () => {
  const back = 1500;
  const flight = fly([...strokes({}, START, back), ...inTheOtherDirection(strokes({ seed: 11 }, back, 6000))]);
  const slower = flight.find(({ at }) => at > back + 40);
  const turned = flight.find(({ at, speed }) => at > back && speed < 0);
  assert.ok(slower.speed < flight.findLast(({ at }) => at <= back).speed * 0.97, 'it should slow down at once');
  assert.ok(turned.at - back < 280, `it turned after ${turned.at - back} ms`);
  assert.ok(hardest(flight) < PACE * 8, `the speed changes by ${hardest(flight)} a second`);
  assert.ok(flight.at(-1).depth < 0.001);
});

test('every screen shows the same flight, whether it is fast, slow or stumbles', () => {
  const events = strokes({}, START, 3400);
  const depthAt = (flight, time) => {
    const i = flight.findIndex(({ at }) => at >= time);
    const [a, b] = [flight[i - 1], flight[i]];
    return a.depth + ((b.depth - a.depth) * (time - a.at)) / (b.at - a.at);
  };
  const best = fly(events, { frames: fps(240) });
  for (const frames of [fps(144), fps(60), fps(30), fps(20), unevenFrames()]) {
    const flight = fly(events, { frames });
    assert.ok(Math.abs(reaches(flight, TOOL_READY) - reaches(best, TOOL_READY)) < 0.08);
    for (let time = 200; time < 5500; time += 50) {
      const off = Math.abs(depthAt(flight, time) - depthAt(best, time));
      assert.ok(off < 0.015, `${off} apart after ${time} ms`);
    }
    const { slowest, fastest } = evenness(flight, 0.12, 0.9);
    assert.ok(slowest > 0.85 && fastest < 1.12, `${slowest} to ${fastest}`);
  }
});

test('a long hiccup doesn\'t throw the camera', () => {
  let frame = 0;
  const flight = fly(strokes({}, START, 3400), { frames: () => ((frame += 1) === 60 ? 250 : 1000 / 60) });
  assert.ok(evenness(flight, 0.12, 0.9).fastest < 1.12);
});

test('one notch is one small, soft step', () => {
  const flight = fly([wheel(START, 100)]);
  assert.ok(flight.at(-1).depth > 0.06 && flight.at(-1).depth < 0.14, `it went ${flight.at(-1).depth}`);
  assert.ok(hardest(flight) < PACE * 3);
});

// ── Everything else that moves the camera. ──

test('keys: steps, big steps, all the way, and back', () => {
  const end = (...events) => fly(events, { seconds: 8 }).at(-1).depth;
  assert.ok(Math.abs(end(key(100, 'ArrowDown')) - 0.156) < 0.01);
  assert.ok(Math.abs(end(key(100, 'PageDown'), key(200, 'PageDown'), key(300, 'PageDown')) - 1.248) < 0.02);
  assert.equal(end(key(100, 'End')).toFixed(3), DEEPEST.toFixed(3));
  assert.equal(end(key(100, 'End'), key(2500, 'Home')).toFixed(3), '0.000');
  assert.ok(end(key(100, ' '), key(1500, ' ', { shiftKey: true })) < 0.001);
  assert.equal(end(key(100, 'ArrowDown', { ctrlKey: true }), key(200, 'a')), 0);
});

test('a key that is held down flies on, and stops soon after it is let go', () => {
  const held = [key(100, 'ArrowDown'), ...Array.from({ length: 45 }, (_, i) => key(600 + i * 33, 'ArrowDown', { repeat: true }))];
  const flight = fly(held);
  assert.ok(evenness(flight, 0.12, 0.6).slowest > 0.8);
  assert.ok(rests(flight) - held.at(-1).at < 1000);
});

test('the Tab key flies to the tool, from the sky and from the depth', () => {
  for (const before of [0, DEEPEST]) {
    const zoom = zoomAt(before);
    zoom.goTo(1);
    assert.equal(zoom.target, 1);
    assert.equal(fly([], { zoom }).at(-1).depth.toFixed(3), '1.000');
  }
});

test('keys fly from every button too, but write in the box, and the space bar presses what is chosen', () => {
  const chosen = {
    'the box': (list) => list.includes('textarea'),
    '"Choose a PDF"': (list) => list.includes('input') && !list.includes('input:not([type="file"])'),
    'the button': (list) => list.includes('button'),
  };
  const flies = (name, matches) => {
    document.activeElement = { matches: (rule) => matches(rule.split(', ')) };
    const zoom = zoomAt(1);
    send(key(0, name));
    zoom.stop();
    return zoom.target !== 1;
  };
  for (const [what, matches] of Object.entries(chosen)) {
    for (const name of ['Home', 'PageUp', 'ArrowUp']) assert.equal(flies(name, matches), what !== 'the box', `${name} on ${what}`);
    assert.equal(flies(' ', matches), false, `space bar on ${what}`);
  }
  document.activeElement = { matches: () => false };
});

test('scrolling on goes past the tool, but not without end, and the way back works from there', () => {
  const flight = fly([...evenly(8, 100, START, 7000), ...evenly(8, -100, 7000, 14000)], { seconds: 14 });
  assert.equal(Math.max(...flight.map(({ depth }) => depth)).toFixed(2), DEEPEST.toFixed(2));
  assert.ok(flight.every(({ depth }) => depth >= 0 && depth <= DEEPEST));
  assert.ok(flight.at(-1).depth < 0.001);
});

test('a new visit starts in the sky again', () => {
  const zoom = zoomAt(1);
  zoom.reset();
  assert.ok(fly([], { zoom }).every(({ depth }) => depth === 0));
});

test('the direction can be turned round in settings.js', () => {
  assert.equal(fly(strokes({}, START, 1500), { motion: { scrollDownDivesIn: false } }).at(-1).depth, 0);
  assert.ok(fly(inTheOtherDirection(strokes({}, START, 1500)), { motion: { scrollDownDivesIn: false } }).at(-1).depth > 0.4);
});

/** The bullets, long enough to scroll. Everything in this list happens over it. */
const longList = () => ({ overflowY: 'auto', scrollHeight: 1000, clientHeight: 400, scrollTop: 0 });

test('a list under the pointer scrolls first, and its last push doesn\'t move the camera', () => {
  const list = longList();
  const zoom = zoomAt(1);
  const over = (at, deltaY) => send({ ...wheel(at, deltaY), target: list });
  assert.equal(over(100, 100).defaultPrevented, false);
  assert.equal(zoom.target, 1);
  list.scrollTop = 600;
  assert.equal(over(200, 100).defaultPrevented, true);
  assert.equal(zoom.target, 1, 'the push that moved the list ends with it');
  over(600, 100);
  assert.ok(zoom.target > 1, 'the next push moves the camera');
  zoom.stop();
});

test('on the way to the tool its faint list stays still, and every push moves the camera', () => {
  const over = (events) => events.map((event) => ({ ...event, target: longList() }));
  // Four notches of the wheel, a swipe of a finger, and a key while the bullets are chosen.
  const pushes = {
    wheel: (at) => over(strokes({}, at, at + 200)),
    finger: (at) => over(thumb(at, at + 1)),
    key: (at) => [key(at, 'ArrowDown')],
  };
  for (const [name, push] of Object.entries(pushes)) {
    for (const before of [0.78, 0.86, 0.95]) {
      document.activeElement = { matches: () => false, ...longList() };
      const zoom = zoomAt(before);
      const flight = fly([...push(0), ...push(1000), ...push(2000)], { zoom, seconds: 4 });
      assert.ok(flight.at(-1).depth >= TOOL_READY, `${name}: stuck at ${flight.at(-1).depth.toFixed(2)}, where the list is only half visible`);
    }
  }
  document.activeElement = { matches: () => false };
});

test('who turns back while the camera is leaving the tool comes back, and doesn\'t scroll the list', () => {
  const zoom = zoomAt(1);
  send(key(0, 'PageUp'));
  zoom.step(1 / 60);
  assert.ok(zoom.depth > TOOL_READY && zoom.target < TOOL_READY);
  assert.equal(zoom.arrived, false);
  assert.equal(send({ ...wheel(500, 100), target: longList() }).defaultPrevented, true);
  zoom.stop();
});

test('pinching and sideways movements belong to the browser', () => {
  const zoom = zoomAt(0);
  assert.equal(send(wheel(100, 100, { ctrlKey: true })).defaultPrevented, false);
  assert.equal(send(wheel(200, 10, { deltaX: 40 })).defaultPrevented, false);
  assert.equal(zoom.target, 0);
  zoom.stop();
});

test('Firefox is asked for lines before pixels', () => {
  // Firefox answers in pixels, and in fewer of them, as soon as the size is read before the unit.
  const zoom = zoomAt(0);
  let unit = null;
  const event = Object.defineProperties(new Event('wheel'), {
    timeStamp: { value: 100 },
    deltaMode: { get: () => { unit ??= 1; return unit; } },
    deltaX: { get: () => { unit ??= 0; return 0; } },
    deltaY: { get: () => { unit ??= 0; return unit ? 3 : 57; } },
  });
  window.dispatchEvent(event);
  const lines = zoom.target;
  zoom.reset();
  send(wheel(2000, 100));
  assert.equal(lines.toFixed(4), zoom.target.toFixed(4));
  zoom.stop();
});

// ── What the camera does on the way. ──

const EVERY = 0.002;         // small steps, as parts of the whole way
const way = Array.from({ length: Math.round(1 / EVERY) + 1 }, (_, i) => ({ at: i * EVERY, ...cameraAt(i * EVERY) }));
const ahead = (camera) => new Vector3(0, 0, 1).applyMatrix3(lookAlong(camera)).normalize();
const between = (from, to) => way.filter(({ at }) => at > from && at < to);
const degrees = (radians) => (radians * 180) / Math.PI;

test('the first screen is where the title was placed', () => {
  const { eye } = cameraAt(0);
  assert.deepEqual(eye.toArray(), [0, 2.75, 0.0125]);
  assert.deepEqual(lookAlong(cameraAt(0)).toArray().map((n) => n + 0), [1, 0, 0, 0, 1, 0, 0, 0.15, -1]);
});

test('from depth 0.76 on the camera stands still, so space looks the same whatever happens above', () => {
  const end = JSON.stringify({ ...cameraAt(1), colors: null });
  for (const { colors, at, ...camera } of between(0.7599, 1)) {
    assert.equal(JSON.stringify({ ...camera, colors: null }), end, `it still moves at ${at}`);
  }
});

test('the camera only ever sinks, along the way that the clouds keep clear', () => {
  for (const [i, { at, eye }] of way.entries()) {
    const sunk = WAY_TOP - eye.y;
    const [x, z] = ['x', 'y'].map((side) => WAY[0][side] + WAY[1][side] * sunk + WAY[2][side] * sunk ** 2 + WAY[3][side] * sunk ** 3);
    assert.ok(Math.hypot(eye.x - x, eye.z - z) < 1e-9, `beside the way at ${at}`);
    if (i > 0) assert.ok(eye.y <= way[i - 1].eye.y, `up again at ${at}`);
  }
});

test('it flies at an even speed until the last cloud is gone', () => {
  const speeds = between(0, 0.70).map(({ at, eye }) => cameraAt(at + EVERY).eye.distanceTo(eye) / EVERY);
  const middle = speeds.reduce((sum, speed) => sum + speed) / speeds.length;
  assert.ok(Math.min(...speeds) > middle * 0.85, `once only ${(Math.min(...speeds) / middle).toFixed(2)} of the usual speed`);
  assert.ok(Math.max(...speeds) < middle * 1.15, `once ${(Math.max(...speeds) / middle).toFixed(2)} times the usual speed`);
});

test('it turns calmly and never with a jerk', () => {
  const turning = way.slice(1).map((camera, i) => (degrees(ahead(camera).angleTo(ahead(way[i]))) / EVERY) * PACE);
  assert.ok(Math.max(...turning) < 45, `${Math.max(...turning).toFixed(0)} degrees in a second`);
  const jerks = turning.slice(1).map((speed, i) => Math.abs(speed - turning[i]));
  assert.ok(Math.max(...jerks) < 1.5, `from one moment to the next ${Math.max(...jerks).toFixed(1)} degrees a second faster`);
});

test('the light changes by about as much in every frame, so nothing flickers', () => {
  const frame = PACE / 60;
  const frames = Array.from({ length: Math.floor(0.74 / frame) }, (_, i) => cameraAt(i * frame).colors);
  for (const name of ['sunlight', 'shadeHigh', 'haze', 'glow', 'dusk', 'day', 'open']) {
    // The root is about what the eye sees of a light.
    const seen = frames.map(({ [name]: light }) => (light.isVector3 ? light.y ** 0.45 : light));
    const changes = seen.slice(1).map((light, i) => light - seen[i]);
    const most = Math.max(...changes.map(Math.abs));
    for (let i = 1; i < changes.length - 1; i += 1) {
      const off = Math.abs(changes[i] - (changes[i - 1] + changes[i + 1]) / 2) / most;
      assert.ok(off < 0.12, `${name} jumps at ${(i * frame).toFixed(3)}, by ${off.toFixed(2)} of its fastest change`);
    }
  }
});

test('below the clouds it looks the same way as on the first screen, back at the moon', () => {
  for (const at of [0.50, 0.54, 0.58]) {
    const apart = degrees(ahead(cameraAt(at)).angleTo(ahead(cameraAt(0))));
    assert.ok(apart < 8, `${apart.toFixed(1)} degrees beside it at ${at}`);
  }
});
