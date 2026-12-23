// Makes the patterns that the clouds are built of, once, at the start: a map of the
// cloud layer, and three 3D blocks with the big shapes, the billows on them and
// the finest detail. Nothing is downloaded.
import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { ScreenPass } from './screen-pass.js';
import noise from './shaders/noise.glsl?raw';
import mapShader from './shaders/map.glsl?raw';
import massShader from './shaders/cloud-mass.glsl?raw';
import shapeShader from './shaders/cloud-shape.glsl?raw';
import shapesShader from './shaders/shapes.glsl?raw';
import fineShader from './shaders/shapes-fine.glsl?raw';

const tiling = {
  format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
  magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
};
const LAYERS = 64;         // of the big shapes, from the lowest cloud to the highest

export async function makeNoise(renderer, size) {
  const map = new WebGLRenderTarget(512, 512, { ...tiling, type: HalfFloatType });
  const billows = block(size);
  const fine = block(size / 2);
  const mass = new WebGL3DRenderTarget(size, size, LAYERS, {
    ...tiling, type: HalfFloatType, minFilter: LinearFilter, generateMipmaps: false,
  });

  const slice = { value: 0 };
  const above = new ScreenPass({ shader: noise + mapShader });
  const cuts = [
    [billows, new ScreenPass({ shader: noise + shapesShader, uniforms: { slice } })],
    [fine, new ScreenPass({ shader: noise + fineShader, uniforms: { slice } })],
    [mass, new ScreenPass({ shader: noise + massShader, uniforms: { slice, map: { value: map.texture } }, defines: sizes() })],
  ];
  await Promise.all([above, ...cuts.map(([, cut]) => cut)].map((part) => part.prepare(renderer)));

  above.draw(renderer, map);
  above.dispose();
  for (const [target, cut] of cuts) {
    for (let layer = 0; layer < target.depth; layer += 1) {
      slice.value = (layer + 0.5) / target.depth;
      // The smaller copies used for distant clouds are made after the last slice.
      target.texture.mipmapsAutoUpdate = layer === target.depth - 1;
      cut.draw(renderer, target, layer);
    }
    cut.dispose();
  }
  return { shapes: { billows: billows.texture, fine: fine.texture, mass: mass.texture }, map: map.texture };
}

/** A block of noise that repeats without a step in all three directions. */
function block(size) {
  const target = new WebGL3DRenderTarget(size, size, size, { ...tiling, mipmapsAutoUpdate: false });
  target.texture.wrapR = RepeatWrapping;   // the third direction isn't one of the options above
  return target;
}

/** The size of the block of big shapes, as cloud-shape.glsl says it. */
function sizes() {
  return Object.fromEntries(['SEA', 'ROOF', 'FLOOR'].map((name) => [
    name, new RegExp(`float ${name} = (-?[\\d.]+)`).exec(shapeShader)[1],
  ]));
}
