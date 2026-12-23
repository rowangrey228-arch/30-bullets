// The mist around the camera, and the clouds that are only drawn while something shows through it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import settings from '../../settings.js';
import { cameraAt } from '../../src/scene/camera.js';

const read = (file) => readFileSync(new URL(`../../src/scene/${file}`, import.meta.url), 'utf8');
const numberIn = (text, name) => Number(new RegExp(`${name} = (-?[\\d.]+)`).exec(text)[1]);
const shape = read('shaders/cloud-shape.glsl');
const [scene, dissolving] = [read('index.js'), read('cloud-shape.js')];
const CLOSE = numberIn(shape, 'float CLOSE');
const THICKNESS = numberIn(read('shaders/cloud-colors.glsl'), 'float THICKNESS');
const CLOUDS_END = numberIn(scene, 'CLOUDS_END');
const FRAME = 1 / settings.motion.introSeconds / 60;   // how deep the camera gets in one frame, or a little less

/** How thick the mist is at a height. This is the shader's own function, read as JavaScript. */
const mistAt = (() => {
  const numbers = [...shape.matchAll(/^const float (\w+) = (-?[\d.]+);/gm)].map(([, name, number]) => `const ${name} = ${number};`);
  const functions = ['arriving', 'hiding', 'mistAt'].map((name) => new RegExp(`^float ${name}\\(.*?\\) \\{[^]*?^\\}`, 'm').exec(shape)[0])
    .map((one) => one.replace('float ', 'function ').replace(/\((?:float|vec3) /, '(').replaceAll('float ', 'const '));
  return new Function('p', 'eye', 'goneFrom', `
    const smoothstep = (from, to, x) => { const s = Math.min(Math.max((x - from) / (to - from), 0), 1); return s * s * (3 - 2 * s); };
    const mix = (a, b, share) => a + (b - a) * share;
    const { min, max, pow, exp, log } = Math;
    ${numbers.join('\n')}
    ${functions.join('\n')}
    return mistAt(p);`);
})();

/** How much of what is behind the mist shows at this depth, in the direction in which it's thinnest. */
function shows(at) {
  const [goneFrom, goneTo] = ['THIN', 'LAST'].map((name) => cameraAt(numberIn(dissolving, name)).eye.y);
  const { eye } = cameraAt(at);
  let most = 0;
  for (let up = -1; up <= 1; up += 0.05) {
    let hidden = 0;
    for (let t = 0.01; t < CLOSE; t += 0.02) hidden += 0.02 * THICKNESS * mistAt({ y: eye.y + up * t }, eye, { x: goneFrom, y: goneTo });
    most = Math.max(most, Math.exp(-hidden));
  }
  return most;
}

test('the clouds are only left out where the mist hides them', () => {
  for (let at = CLOUDS_END; at < numberIn(dissolving, 'THIN'); at += FRAME) {
    assert.ok(shows(at) < 0.01, `${(100 * shows(at)).toFixed(1)} percent of them would show at ${at.toFixed(3)}`);
  }
});

test('on the way back up they are calm before they come into view', () => {
  const share = shows(CLOUDS_END - 8 * FRAME);
  assert.ok(share < 0.03, `after eight frames ${(100 * share).toFixed(1)} percent of them show already`);
});

test('the mist is drawn until nothing is left of it', () => {
  assert.ok(numberIn(scene, 'MIST_END') >= numberIn(dissolving, 'LAST'));
});
