// Our moon is made of numbers, not of a photo. So these tests check that the numbers still add up to our moon.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CHART, DARKEST, FILL, craterMarks, drawChart, dustMarks, onBall } from '../../src/scene/moon-marks.js';
import { craters, rays } from '../../src/scene/moon-map.js';

const chart = drawChart();

/** How much dark plain there is at a place on the moon, and how dark it is there. */
function ground(east, north) {
  const [column, row] = onBall(east, north).map((part) => Math.floor(((part * FILL + 1) / 2) * CHART));
  const [plain, dark] = chart.subarray((row * CHART + column) * 4);
  return { plain: plain / 255, dark: plain ? (dark / plain) * DARKEST : 0 };
}

test('the dark plains lie where everybody knows them', () => {
  const plains = { 'Sea of Rains': [-18, 38], 'Sea of Serenity': [18, 28], 'Sea of Tranquillity': [30, 8], 'Sea of Crises': [59, 17],
    'Sea of Nectar': [34, -16], 'Sea of Fertility': [52, -4], 'Sea of Moisture': [-39, -24], 'Sea of Clouds': [-16, -21], 'Ocean of Storms': [-55, 15] };
  for (const [name, at] of Object.entries(plains)) assert.equal(ground(...at).plain, 1, name);
  const land = { Tycho: [-11, -43], 'the south pole': [0, -80], 'the Apennines': [-1, 20], 'west of Nectar': [18, -14], 'the south east': [40, -45], 'the north pole': [0, 80] };
  for (const [name, at] of Object.entries(land)) assert.equal(ground(...at).plain, 0, name);
});

test('Tranquillity is darker than Nectar, as on the real moon', () => {
  assert.ok(ground(30, 8).dark > ground(34, -16).dark + 0.2);
});

test('between a quarter and two fifths of the side we see is dark plain', () => {
  let plain = 0;
  for (let i = 0; i < chart.length; i += 4) plain += chart[i] / 255;
  const share = plain / (Math.PI * ((CHART / 2) * FILL) ** 2);
  assert.ok(share > 0.25 && share < 0.4, `${(share * 100).toFixed(0)} %`);
});

test('every crater and every patch of dust lies on the ball, on the side we see', () => {
  for (const marks of [craterMarks(chart), dustMarks(chart)]) {
    assert.ok(marks.length > 8 * 5000 && marks.length % 8 === 0);
    assert.ok(marks.every(Number.isFinite));
    for (let i = 0; i < marks.length; i += 8) {
      const [x, y, z, size] = marks.subarray(i);
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-4 && size > 0);
    }
  }
});

test('small craters are far more common than large ones', () => {
  const marks = craterMarks(chart);
  const count = (from, to) => marks.filter((size, i) => i % 8 === 3 && i >= craters.length * 8 && size * 2 * 1737.4 > from && size * 2 * 1737.4 <= to).length;
  assert.ok(count(8, 16) > 3 * count(16, 32) && count(16, 32) > 3 * count(32, 64));
});

test('the moon looks the same every time', () => {
  assert.deepEqual(craterMarks(chart), craterMarks(drawChart()));
  assert.deepEqual(dustMarks(chart), dustMarks(drawChart()));
});

test('Tycho has the longest rays', () => {
  const longest = ({ reach, long }) => Math.max(reach, ...long.map(([, , to]) => to));
  assert.equal(rays.toSorted((a, b) => longest(b) - longest(a))[0].name, 'Tycho');
});

test('the picture is shown the way it was painted', () => {
  const read = (name) => readFileSync(new URL(`../../src/scene/${name}`, import.meta.url), 'utf8');
  const shown = read('shaders/moon.glsl');
  assert.equal(Number(shown.match(/MOON_FILL = ([\d.]+)/)[1]), FILL);
  // The light ends where the sun stands on the horizon of the moon.
  const sun = Number(read('moon.js').match(/SUN = \{ right: ([\d.]+)/)[1]);
  assert.ok(Math.abs(Number(shown.match(/MOON_LIT = ([\d.]+)/)[1]) - Math.cos((sun * Math.PI) / 180)) < 0.001);
});
