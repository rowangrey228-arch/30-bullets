// Makes the cloud patterns once, at the start: a 3D block of shapes and a flat
// map of the cloud layer. Nothing is downloaded.
import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat,
  WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { ScreenPass } from './screen-pass.js';
import noise from './shaders/noise.glsl?raw';
import mapShader from './shaders/map.glsl?raw';
import shapesShader from './shaders/shapes.glsl?raw';

const tiling = {
  format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
  magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
};

export async function makeNoise(renderer, size) {
  const shapes = new WebGL3DRenderTarget(size, size, size, { ...tiling, wrapR: RepeatWrapping, mipmapsAutoUpdate: false });
  const slice = { value: 0 };
  const cut = new ScreenPass({ shader: noise + shapesShader, uniforms: { slice } });
  const map = new WebGLRenderTarget(512, 512, { ...tiling, type: HalfFloatType });
  const above = new ScreenPass({ shader: noise + mapShader });
  await Promise.all([cut.prepare(renderer), above.prepare(renderer)]);

  for (let layer = 0; layer < size; layer += 1) {
    slice.value = (layer + 0.5) / size;
    // The smaller copies used for distant clouds are made after the last slice.
    shapes.texture.mipmapsAutoUpdate = layer === size - 1;
    cut.draw(renderer, shapes, layer);
  }
  above.draw(renderer, map);
  cut.dispose();
  above.dispose();
  return { shapes: shapes.texture, map: map.texture };
}
