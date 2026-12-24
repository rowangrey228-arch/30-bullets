// Makes the patterns that the clouds are built of, once, at the start: a map of the
// sea of clouds, and two 3D blocks with the billows on it and the finest detail.
// Nothing is downloaded.
import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { ScreenPass } from './screen-pass.js';
import noise from './shaders/noise.glsl?raw';
import heightsShader from './shaders/heights.glsl?raw';
import mapShader from './shaders/map.glsl?raw';
import shapeShader from './shaders/cloud-shape.glsl?raw';
import shapesShader from './shaders/shapes.glsl?raw';
import fineShader from './shaders/shapes-fine.glsl?raw';

const tiling = {
  format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
  magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
};

const MAP = 1024;   // points along each side of the map

export async function makeNoise(renderer, size) {
  const heights = new WebGLRenderTarget(MAP, MAP, { ...tiling, type: HalfFloatType });
  const map = heights.clone();
  const billows = block(size);
  const fine = block(size / 2);

  const slice = { value: 0 };
  const above = [
    [heights, new ScreenPass({ shader: noise + heightsShader, defines: sizes() })],
    [map, new ScreenPass({ shader: noise + mapShader, defines: sizes(), uniforms: { heights: { value: heights.texture } } })],
  ];
  const cuts = [
    [billows, new ScreenPass({ shader: noise + shapesShader, uniforms: { slice } })],
    [fine, new ScreenPass({ shader: noise + fineShader, uniforms: { slice } })],
  ];
  await Promise.all([...above, ...cuts].map(([, pass]) => pass.prepare(renderer)));

  for (const [target, pass] of above) {
    pass.draw(renderer, target);
    pass.dispose();
  }
  heights.dispose();
  for (const [target, cut] of cuts) {
    for (let layer = 0; layer < target.depth; layer += 1) {
      slice.value = (layer + 0.5) / target.depth;
      // The smaller copies used for distant clouds are made after the last slice.
      target.texture.mipmapsAutoUpdate = layer === target.depth - 1;
      cut.draw(renderer, target, layer);
    }
    cut.dispose();
  }
  return { shapes: { map: map.texture, billows: billows.texture, fine: fine.texture } };
}

/** A block of noise that repeats without a step in all three directions. */
function block(size) {
  const target = new WebGL3DRenderTarget(size, size, size, { ...tiling, mipmapsAutoUpdate: false });
  target.texture.wrapR = RepeatWrapping;   // the third direction isn't one of the options above
  return target;
}

/** The size of the sea and its mounds, as cloud-shape.glsl says it. */
function sizes() {
  return Object.fromEntries(['SEA', 'TOP', 'HILLS'].map((name) => [
    name, new RegExp(`float ${name} = (-?[\\d.]+)`).exec(shapeShader)[1],
  ]));
}
