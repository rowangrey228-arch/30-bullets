// The quality watcher, tried on pretend devices.
import assert from 'node:assert/strict';
import test from 'node:test';
import { guessLevel, levels, watchSpeed } from '../../src/quality.js';

/** Lets a device draw for a while. `times` says how many milliseconds each level takes it. */
function use(speed, times, frames = 1200) {
  const used = [];
  for (let i = 0; i < frames; i += 1) {
    used.push(speed.level);
    speed.frame(times[speed.level]);
  }
  return used;
}

test('a fast computer keeps the finest picture', () => {
  const used = use(watchSpeed({ start: 2, finest: 2 }), [16.7, 16.7, 16.7]);
  assert.deepEqual(new Set(used), new Set([2]));
});

test('a slow computer gets a simpler picture within two seconds', () => {
  const used = use(watchSpeed({ start: 2, finest: 2 }), [16.7, 33, 60]);
  assert.equal(used.at(-1), 0);
  let time = 0;
  const waited = used.findIndex((level, i) => { time += [16.7, 33, 60][level]; return level === 1; });
  assert.ok(waited < 50, `it took ${waited} frames to notice`);
});

test('a phone with time to spare gets a finer picture, but never the finest', () => {
  const { start, finest } = guessLevel('Mali-G52', true);
  assert.equal(start, 0);
  const used = use(watchSpeed({ start, finest }), [16.7, 16.7, 16.7]);
  assert.equal(used.at(-1), 1);
  assert.ok(!used.includes(2));
});

test('a finer picture that is too slow is tried once and never again', () => {
  const used = use(watchSpeed({ start: 1, finest: 2 }), [16.7, 16.7, 40], 4000);
  const changes = used.filter((level, i) => i > 0 && level !== used[i - 1]).length;
  assert.equal(used.at(-1), 1);
  assert.equal(changes, 2);
});

test('a phone that saves power at 30 frames a second keeps its picture', () => {
  const used = use(watchSpeed({ start: 1, finest: 1 }), [33.3, 33.3, 33.3], 4000);
  assert.equal(used.at(-1), 1);
  const simple = used.filter((level) => level === 0).length;
  assert.ok(simple / used.length < 0.1, `${simple} of ${used.length} frames were simpler`);
});

test('a hidden tab and single hiccups change nothing', () => {
  const speed = watchSpeed({ start: 2, finest: 2 });
  for (let i = 0; i < 2000; i += 1) speed.frame(i % 40 === 0 ? 5000 : i % 7 === 0 ? 45 : 16.7);
  assert.equal(speed.level, 2);
});

test('the galaxy alone, which is quick to draw, never asks for finer clouds', () => {
  const speed = watchSpeed({ start: 0, finest: 2 });
  for (let i = 0; i < 2000; i += 1) speed.frame(16.7, false);
  assert.equal(speed.level, 0);
});

test('a fast screen of 120 frames a second counts as fast', () => {
  const used = use(watchSpeed({ start: 1, finest: 2 }), [8.3, 8.3, 11]);
  assert.equal(used.at(-1), 2);
});

test('every level asks for more than the one before', () => {
  for (let i = 1; i < levels.length; i += 1) {
    for (const part of ['cloudRays', 'cloudPixels', 'cloudSteps', 'pixels', 'stars']) {
      assert.ok(levels[i][part] > levels[i - 1][part], `${levels[i].name} has no more ${part}`);
    }
  }
});

test('the first guess fits the graphics card', () => {
  assert.equal(guessLevel('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11)', false).start, 2);
  assert.equal(guessLevel('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11)', false).start, 1);
  assert.equal(guessLevel('Apple GPU', true).start, 1);
  assert.equal(guessLevel('Adreno (TM) 610', true).start, 0);
});
