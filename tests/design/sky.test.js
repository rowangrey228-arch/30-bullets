import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DataUtils } from 'three';
import { cameraAt } from '../../src/scene/camera.js';
import { lightFor } from '../../src/scene/colors.js';
import { paintSkyColors } from '../../src/scene/sky-colors.js';

const read = (name) => readFileSync(new URL(`../../src/scene/shaders/${name}.glsl`, import.meta.url), 'utf8');

// The shader works on three colors at once, but on each of them alone. So the same lines also work for one number.
const body = read('tone').match(/vec3 toScreen\(vec3 light\) \{([\s\S]*)\}/)[1].replace(/vec3 (\w+) =/g, 'const $1 =');
const toScreen = new Function('light', 'vec3', 'max', 'min', 'pow', 'step', 'mix', body);
const shown = (light) => toScreen(
  light, Number, Math.max, Math.min, Math.pow, (edge, x) => (x < edge ? 0 : 1), (a, b, share) => a * (1 - share) + b * share,
);
const onScreen = (light) => light.map((part) => shown(part) * 255);
const hex = (part) => part.toString(16).padStart(2, '0');

test('lightFor and toScreen are each other\'s reverse, for every color', () => {
  for (let value = 0; value < 256; value += 1) {
    const color = [value, 255 - value, (value * 7) % 256];
    onScreen(lightFor(`#${color.map(hex).join('')}`).toArray()).forEach((part, i) => {
      assert.ok(Math.abs(part - color[i]) < 0.02, `${color} becomes ${part}`);
    });
  }
});

test('more light is never darker, and bright white keeps its detail', () => {
  let before = -1;
  for (let light = 0; light <= 8; light += 0.01) {
    const now = shown(light);
    assert.ok(now > before);
    before = now;
  }
  assert.ok(shown(1) < 0.94);
  assert.ok(shown(2) - shown(1) > 0.04);
  assert.ok(shown(100) < 1.005);
});

test('the night sky is dark and cold, and darkest at the top', () => {
  const { image: { data, width, height } } = paintSkyColors();
  for (let y = 0; y < height; y += 1) {
    let before = Infinity;
    for (let x = 0; x < width; x += 1) {
      const degrees = Math.asin((x / (width - 1)) ** 2) * (180 / Math.PI);
      const at = (y * width + x) * 4;
      const [r, g, b] = onScreen([0, 1, 2].map((part) => DataUtils.fromHalfFloat(data[at + part])));
      const where = `${degrees.toFixed(1)} degrees up: ${[r, g, b].map(Math.round)}`;
      assert.ok(b > g && g > r, `cold, ${where}`);
      assert.ok(b < 125, `dark, ${where}`);
      // It only gets darker on the way up, so there are no bands.
      const bright = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      assert.ok(bright <= before + 0.05, `no bands, ${where}`);
      before = bright;
    }
  }
});

test('on the way down the light changes evenly, and stays cold', () => {
  const names = ['sunlight', 'shadeHigh', 'shadeLow', 'below', 'belowClouds', 'haze', 'dusk'];
  let before = null;
  for (let step = 0; step <= 100; step += 1) {
    const { colors } = cameraAt(step / 100);
    for (const name of names) {
      const [r, g, b] = onScreen(colors[name].toArray());
      const where = `${name} at ${step / 100}: ${[r, g, b].map(Math.round)}`;
      assert.ok(r <= g + 1 && g <= b + 1, `cold, never pink or purple, ${where}`);
      if (before) assert.ok(Math.abs(before[name] - g) < 9, `no jump, ${where}`);
    }
    before = Object.fromEntries(names.map((name) => [name, onScreen(colors[name].toArray())[1]]));
  }
});

test('the moon is gone before space opens, and then nothing of the night is left over the galaxy', () => {
  for (let at = 0; at <= 1; at += 0.001) {
    const { open, day } = cameraAt(at).colors;
    if (open > 0) assert.equal(day, 0, `day at ${at}`);
    if (at > 0.7501) assert.equal(open, 1, `open at ${at}`);
  }
});
