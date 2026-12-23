// The grain that hides the steps of the rays.
import assert from 'node:assert/strict';
import test from 'node:test';
import { grain, SIDE } from '../../src/scene/grain.js';

const numbers = grain();
const at = (x, y) => numbers[((y + SIDE) % SIDE) * SIDE + ((x + SIDE) % SIDE)];

test('every number between 0 and 1 is there once', () => {
  const sorted = [...numbers].sort((a, b) => a - b);
  assert.equal(new Set(sorted).size, SIDE * SIDE);
  assert.ok(sorted.every((number, i) => Math.abs(number - (i + 0.5) / (SIDE * SIDE)) < 1e-6));
});

test('small groups of rays always begin evenly spread, much more so than by chance', () => {
  let sum = 0;
  for (let y = 0; y < SIDE; y += 1) {
    for (let x = 0; x < SIDE; x += 1) {
      let group = 0;
      for (let down = -1; down <= 1; down += 1) for (let across = -1; across <= 1; across += 1) group += at(x + across, y + down);
      sum += (group / 9 - 0.5) ** 2;
    }
  }
  const byChance = Math.sqrt(1 / 12 / 9);
  const spread = Math.sqrt(sum / (SIDE * SIDE));
  assert.ok(spread < byChance * 0.5, `${spread} is not half of ${byChance}`);
});

test('there is no regular pattern in it', () => {
  // In a regular pattern, a ray and the one some steps away always differ by about the same.
  for (let down = 0; down <= 5; down += 1) {
    for (let across = -5; across <= 5; across += 1) {
      if (down === 0 && across <= 0) continue;
      let cos = 0, sin = 0;
      for (let y = 0; y < SIDE; y += 1) {
        for (let x = 0; x < SIDE; x += 1) {
          const turn = (at(x + across, y + down) - at(x, y)) * 2 * Math.PI;
          cos += Math.cos(turn); sin += Math.sin(turn);
        }
      }
      const same = Math.hypot(cos, sin) / (SIDE * SIDE);
      assert.ok(same < 0.5, `${across}, ${down}: ${same}`);
    }
  }
});
