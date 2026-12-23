// Makes the patterns that the clouds are built of once, at the start: a map of the
// cloud layer, a 3D block with its big shapes, and two smaller 3D blocks with the
// billows and the finest detail on them. Nothing is downloaded.
import {
  ClampToEdgeWrapping, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat,
  WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { ScreenPass } from './screen-pass.js';
import noise from './shaders/noise.glsl?raw';
import mapShader from './shaders/map.glsl?raw';
import massShader from './shaders/cloud-mass.glsl?raw';
import shapesShader from './shaders/shapes.glsl?raw';
import fineShader from './shaders/shapes-fine.glsl?raw';

const tiling = {
  format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping,
  magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
};

export async function makeNoise(renderer, size) {
  const map = new WebGLRenderTarget(512, 512, { ...tiling, type: HalfFloatType });
  const billows = block(size, size, size);
  const fine = block(size / 2, size / 2, size / 2);
  // Its layers lie on top of each other, from the lowest cloud to the highest.
  const mass = block(size, size, size / 2, { type: HalfFloatType, wrapR: ClampToEdgeWrapping });

  const slice = { value: 0 };
  const above = new ScreenPass({ shader: noise + mapShader });
  const cuts = [
    [billows, new ScreenPass({ shader: noise + shapesShader, uniforms: { slice } })],
    [fine, new ScreenPass({ shader: noise + fineShader, uniforms: { slice } })],
    [mass, new ScreenPass({ shader: noise + massShader, uniforms: { slice, map: { value: map.texture } } })],
  ];
  await Promise.all([above, ...cuts.map(([, cut]) => cut)].map((pass) => pass.prepare(renderer)));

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

function block(width, height, depth, options = {}) {
  return new WebGL3DRenderTarget(width, height, depth, { ...tiling, mipmapsAutoUpdate: false, ...options });
}
