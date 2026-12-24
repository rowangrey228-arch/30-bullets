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
  for (const times of [[16.7, 33, 60], [16.7, 16.7, 33]]) {
    const used = use(watchSpeed({ start: 2, finest: 2 }), times);
    const waited = used.findIndex((level) => level < 2) * times[2];
    assert.ok(waited > 0 && waited <= 2000, `it took ${waited} milliseconds to notice`);
    assert.equal(times[used.at(-1)], 16.7);
  }
});

test('a very slow computer gets the simplest picture after a few frames', () => {
  // More than 250 milliseconds for a frame was once taken for a hidden tab, so the slowest devices were never helped.
  for (const [start, times] of [[1, [140, 300, 700]], [2, [140, 300, 700]], [1, [400, 800, 1600]]]) {
    const used = use(watchSpeed({ start, finest: 2 }), times, 60);
    assert.ok(used.indexOf(0) <= 3, `level ${used.join('')}`);
    assert.deepEqual(new Set(used.slice(3)), new Set([0]));
  }
});

test('a computer with 5 to 10 frames a second needn\'t wait long either', () => {
  for (const times of [[45, 100, 200], [60, 120, 240]]) {
    const used = use(watchSpeed({ start: 2, finest: 2 }), times, 200);
    const waited = used.indexOf(0) * times[2];
    assert.ok(waited > 0 && waited <= 2500, `it took ${waited} milliseconds`);
    assert.deepEqual(new Set(used.slice(20)), new Set([0]));
  }
});

test('a slow device keeps the simpler picture, even when that helps only a little', () => {
  const used = use(watchSpeed({ start: 1, finest: 2 }), [95, 100, 160], 2000);
  assert.deepEqual(new Set(used.slice(40)), new Set([0]));
});

test('a picture that is too slow only in the middle of the flight makes two flights stutter at most', () => {
  for (const middle of [34, 60]) for (const top of [2000, 20000]) {
    const speed = watchSpeed({ start: 2, finest: 2 });
    const stutters = [];
    for (let flight = 0; flight < 8; flight += 1) {
      let frames = 0;
      for (let time = 0; time < top; time += 16.7) speed.frame(16.7);     // the visitor looks at the first screen
      for (let time = 0; time < 3000;) {                                  // and then flies for three seconds
        const ms = [16.7, 16.7, middle][speed.level];
        if (ms > 21) frames += 1;
        time += ms;
        speed.frame(ms);
      }
      stutters.push(frames);
    }
    assert.ok(stutters[0] < 40 && stutters.filter(Boolean).length <= 2, `slow frames in every flight: ${stutters}`);
  }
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
  for (let i = 0; i < 2000; i += 1) speed.frame(i % 40 < 2 ? 5000 : i % 7 === 0 ? 45 : 16.7);
  assert.equal(speed.level, 2);
});

test('whoever rests in the mist gets no finer picture', () => {
  const speed = watchSpeed({ start: 0, finest: 2 });
  for (let i = 0; i < 2000; i += 1) speed.frame(8, false);
  // Its quick frames don't make up for missing ones above the clouds either.
  for (let flight = 0; flight < 50; flight += 1) {
    for (let i = 0; i < 30; i += 1) speed.frame(16.7, true);
    for (let i = 0; i < 100; i += 1) speed.frame(8, false);
  }
  assert.equal(speed.level, 0);
});

test('a phone that is quick in the mist keeps a picture that it can also draw above the clouds', () => {
  const speed = watchSpeed({ start: 0, finest: 1 });
  const stutters = [];
  for (let flight = 0; flight < 8; flight += 1) {
    let slow = 0;
    const fly = (seconds, times, cloudy) => {
      for (let time = 0; time < seconds * 1000;) {
        const ms = times[speed.level];
        if (ms > 21) slow += 1;
        time += ms;
        speed.frame(ms, cloudy);
      }
    };
    fly(flight === 0 ? 1.4 : 5, [16.7, 30], true);    // first only just long enough to try the finer picture
    fly(10, [16.7, 16.7], false);
    fly(1, [16.7, 30], true);
    stutters.push(slow);
  }
  assert.equal(speed.level, 0);
  assert.ok(stutters[0] < 60 && stutters.slice(1).every((slow) => slow === 0), `slow frames in every flight: ${stutters}`);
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
