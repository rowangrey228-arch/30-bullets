// The water on the glass behind the title: does it sit there the way real drops do?
import assert from 'node:assert/strict';
import test from 'node:test';
import { condense, NUMBERS } from '../../src/scene/glass-water.js';
import { repeatable } from '../../src/scene/placing.js';

const panels = {
  laptop: { width: 5.6, height: 1.55, grain: 1 / 220 },
  phone: { width: 4.6, height: 3.7, grain: 0.6 / 78 },
};

function waterOn(panel, seed = 7) {
  const { spots, patches } = condense({ ...panel, random: repeatable(seed) });
  const all = Array.from({ length: spots.length / NUMBERS }, (_, i) => {
    const [x, y, radius, wipes] = spots.subarray(i * NUMBERS);
    return { x, y, radius, wipes };
  });
  return { spots, patches, drops: all.filter(({ wipes }) => wipes === 0), wiped: all.filter(({ wipes }) => wipes > 0) };
}

for (const [name, panel] of Object.entries(panels)) {
  const { spots, patches, drops, wiped } = waterOn(panel);

  test(`${name}: the water is the same on every visit`, () => {
    assert.deepEqual(waterOn(panel).spots, spots);
  });

  test(`${name}: there are thousands of tiny drops and only a few big ones`, () => {
    const sizes = drops.map(({ radius }) => radius / panel.grain);
    const share = (test) => sizes.filter(test).length / sizes.length;
    assert.ok(drops.length > 4000 && drops.length < 40000, `${drops.length} drops`);
    assert.ok(share((size) => size < 1.5) > 0.6);
    assert.ok(share((size) => size > 4) < 0.04);
    assert.ok(share((size) => size > 4) > 0);
  });

  test(`${name}: no drop lies on another one`, () => {
    // Drops touch only inside a trail, where one ran into the other.
    const cells = new Map();
    const cell = panel.grain * 12;
    const key = (x, y) => `${Math.floor(x / cell)} ${Math.floor(y / cell)}`;
    for (const drop of drops) cells.set(key(drop.x, drop.y), [...(cells.get(key(drop.x, drop.y)) ?? []), drop]);
    let touching = 0;
    for (const drop of drops) {
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]]) {
        for (const other of cells.get(key(drop.x + x * cell, drop.y + y * cell)) ?? []) {
          if (other !== drop && Math.hypot(other.x - drop.x, other.y - drop.y) < (other.radius + drop.radius) * 0.98) touching += 1;
        }
      }
    }
    assert.ok(touching < 30, `${touching} drops touch`);
  });

  test(`${name}: everything lies on the panel`, () => {
    const over = panel.grain * 2;   // the clear ring around a drop may reach a little further
    for (const { x, y } of [...drops, ...wiped]) {
      assert.ok(Math.abs(x) < panel.width / 2 + over && Math.abs(y) < panel.height / 2 + over, `${x}, ${y}`);
    }
  });

  test(`${name}: some places are wetter than others`, () => {
    const { picture, columns, rows } = patches;
    assert.equal(picture.length, columns * rows);
    assert.ok(Math.max(...picture) - Math.min(...picture) > 120);
  });
}
