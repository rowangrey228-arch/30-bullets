// The water and the ice on the glass behind the title: do they sit there the way they do on a real window?
import assert from 'node:assert/strict';
import test from 'node:test';
import { freeze } from '../../src/scene/glass-ice.js';
import { condense, runDown } from '../../src/scene/glass-water.js';
import { repeatable } from '../../src/scene/placing.js';

// The real sizes at 1440 x 900 and at 390 x 844.
const panels = {
  laptop: { width: 10.22, height: 3.13, grain: 0.00689 },
  phone: { width: 7.91, height: 3.67, grain: 0.0104 },
};

function waterOn(panel, seed = 7) {
  const random = repeatable(seed);
  const { spots, patches } = condense({ ...panel, random, drips: runDown({ ...panel, random }) });
  const all = Array.from({ length: spots.length / 8 }, (_, i) => {
    const [x, y, radius, wipes] = spots.subarray(i * 8);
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
    // Drops touch only where one ran down, and in the tail it draws behind it.
    const tails = runDown({ ...panel, random: repeatable(7) }).flatMap(({ points }) => points);
    const inTail = ({ x, y }) => tails.some((point) => Math.hypot(point.x - x, point.y - y) < point.radius * 1.5);
    const cells = new Map();
    const cell = panel.grain * 12;
    const key = (x, y) => `${Math.floor(x / cell)} ${Math.floor(y / cell)}`;
    for (const drop of drops) cells.set(key(drop.x, drop.y), [...(cells.get(key(drop.x, drop.y)) ?? []), drop]);
    let touching = 0;
    for (const drop of drops) {
      for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1]]) {
        for (const other of cells.get(key(drop.x + x * cell, drop.y + y * cell)) ?? []) {
          if (other !== drop && Math.hypot(other.x - drop.x, other.y - drop.y) < (other.radius + drop.radius) * 0.98 && !inTail(drop)) touching += 1;
        }
      }
    }
    assert.equal(touching, 0);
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

  const ice = (amount, seed = 7) => freeze({ ...panel, amount, random: repeatable(seed) });
  const { blades, cover } = ice(1);

  test(`${name}: the ice is the same on every visit`, () => {
    assert.deepEqual(ice(1).blades, blades);
  });

  test(`${name}: ice grows in some spots and leaves the rest of the glass free`, () => {
    const frozen = cover.picture.filter((there) => there > 60).length / cover.picture.length;
    assert.ok(frozen > 0.15 && frozen < 0.65, `${Math.round(frozen * 100)} % is frozen`);
  });

  test(`${name}: the setting decides how much of it is frozen`, () => {
    assert.equal(ice(0).blades.length, 0);
    assert.ok(ice(0.5).blades.length < blades.length * 0.8);
    assert.ok(ice(2).blades.length > blades.length * 1.2);
  });

  test(`${name}: ice starts on the panel and never grows past its edge`, () => {
    for (let i = 0; i < blades.length; i += 8) {
      const [x, y, angle, length, bend] = blades.subarray(i, i + 5);
      const middle = angle + bend / 2;
      const [endX, endY] = [x + Math.cos(middle) * length, y + Math.sin(middle) * length];
      const over = panel.grain * 4;
      assert.ok(Math.abs(endX) < panel.width / 2 + over && Math.abs(endY) < panel.height / 2 + over, `${endX}, ${endY}`);
    }
  });
}
