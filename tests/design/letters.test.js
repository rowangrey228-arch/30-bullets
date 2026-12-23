// The letters of the title: how exactly their edges are known.
import assert from 'node:assert/strict';
import test from 'node:test';
import { distances } from '../../src/scene/letters.js';

const SIZE = 160;

/** Draws a shape the way a browser draws a letter: every pixel holds how much of it is covered. */
function draw(insideAt) {
  const ink = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < ink.length; i += 1) {
    let covered = 0;
    for (let part = 0; part < 256; part += 1) {
      const x = (i % SIZE) + ((part % 16) + 0.5) / 16 - 0.5;
      const y = Math.floor(i / SIZE) + (Math.floor(part / 16) + 0.5) / 16 - 0.5;
      if (insideAt(x, y) > 0) covered += 1;
    }
    ink[i] = Math.round((covered / 256) * 255);
  }
  return ink;
}

/** The biggest mistake, among all pixels this close to the edge. */
function worst(insideAt, near) {
  const found = distances(draw(insideAt), SIZE, SIZE, 30);
  let most = 0;
  for (let y = 25; y < SIZE - 25; y += 1) {
    for (let x = 25; x < SIZE - 25; x += 1) {
      const real = insideAt(x, y);
      if (Math.abs(real) <= near) most = Math.max(most, Math.abs(found[y * SIZE + x] - real));
    }
  }
  return most;
}

test('edges at any angle are straight, to less than a tenth of a pixel', () => {
  for (const degrees of [0, 1, 4, 11, 27, 45, 72, 90]) {
    const angle = (degrees * Math.PI) / 180;
    const bar = (x, y) => 17.3 - Math.abs((x - 80.2) * Math.sin(angle) + (y - 79.6) * Math.cos(angle));
    assert.ok(worst(bar, 3) < 0.1, `at ${degrees} degrees it is off by ${worst(bar, 3).toFixed(3)} pixels`);
  }
});

test('round letters are round', () => {
  const ring = (x, y) => 12 - Math.abs(Math.hypot(x - 79.7, y - 80.4) - 38);
  assert.ok(worst(ring, 3) < 0.1, `it is off by ${worst(ring, 3).toFixed(3)} pixels`);
});

test('inside a letter counts up, outside counts down, and far away it stops', () => {
  const disc = (x, y) => 40 - Math.hypot(x - 80, y - 80);
  const found = distances(draw(disc), SIZE, SIZE, 30);
  assert.equal(found[80 * SIZE + 80], 30);
  assert.ok(Math.abs(found[80 * SIZE + 130] + 10) < 0.7);
  assert.ok(found[2 * SIZE + 2] <= -30 + 0.01);
});
