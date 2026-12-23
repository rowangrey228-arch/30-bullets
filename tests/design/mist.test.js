// The mist around the camera, and the clouds that are only drawn while something shows through it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { cameraAt } from '../../src/scene/camera.js';

const numberIn = (file, name) => {
  const text = readFileSync(new URL(`../../src/scene/${file}`, import.meta.url), 'utf8');
  return Number(new RegExp(`${name} ?(-?[\\d.]+)`).exec(text)[1]);
};
const inShape = (name) => numberIn('shaders/cloud-shape.glsl', name);

test('the clouds are only left out where the mist hides them', () => {
  const { y } = cameraAt(numberIn('index.js', 'CLOUDS_END =')).eye;
  const even = inShape('float TOP =') - inShape('inside = 1.0 - smoothstep\\(TOP -');
  assert.ok(y < even, `at height ${y} the mist isn't the same in every direction yet, only from ${even} on`);
  const thickness = numberIn('shaders/cloud-colors.glsl', 'float THICKNESS =');
  const shows = Math.exp(-thickness * inShape('float MIST =') * inShape('float CLOSE ='));
  assert.ok(shows < 0.01, `${(100 * shows).toFixed(1)} percent of what is behind it still shows`);
});

test('the mist is drawn until nothing is left of it', () => {
  assert.ok(numberIn('index.js', 'MIST_END =') >= numberIn('cloud-shape.js', 'LAST ='));
});
