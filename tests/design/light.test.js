// The block of light around the camera's way: nothing in view may lie outside it,
// and the two shaders that use it have to agree about it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { Vector2 } from 'three';

// The shaders are text files. The bundler knows how to import them, Node has to be told.
registerHooks({
  load(url, context, next) {
    if (!url.endsWith('?raw')) return next(url, context);
    const text = readFileSync(new URL(url.replace('?raw', '')), 'utf8');
    return { format: 'module', source: `export default ${JSON.stringify(text)}`, shortCircuit: true };
  },
});
const { blockFor, spotsInView } = await import('../../src/scene/cloud-light.js');
const { LENS } = await import('../../src/scene/placing.js');

const shader = (name) => readFileSync(new URL(`../../src/scene/shaders/${name}.glsl`, import.meta.url), 'utf8');

for (const [screen, wide] of [['a laptop', 1.6], ['a phone', 390 / 844], ['a very wide screen', 32 / 9]]) {
  test(`everything in view on ${screen} lies inside the block of light`, () => {
    const lens = new Vector2(LENS * wide, LENS);
    const { x: front, y: slope, z: narrow, w: spread } = blockFor(lens);
    let spots = 0;
    for (const spot of spotsInView(lens)) {
      const away = front - spot.z;
      assert.ok(away > 0, `${spot.z} is in front of the block`);
      assert.ok(Math.abs(spot.x) < slope * away + narrow, `${spot.x} is beside the block`);
      assert.ok(Math.log(1 + away / 3) * spread < 1.001, `${spot.z} is behind the block`);
      spots += 1;
    }
    assert.ok(spots > 1000);
  });
}

test('both shaders agree about the block', () => {
  const parts = [/vec3 inBlock\(vec3 p\) \{[^}]+\}/, /const float THICKNESS = [\d.]+;/, /const float SOFT = [\d.]+;/, /const float NEARNESS = [\d.]+;/];
  for (const part of parts) {
    const [there] = part.exec(shader('cloud-light'));
    const [here] = part.exec(shader('clouds'));
    assert.equal(here, there);
  }
});
