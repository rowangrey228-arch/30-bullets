// Paints the clouds that are too far away to fly through, once at the start. See far-clouds.glsl.
import {
  HalfFloatType, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, WebGLRenderTarget,
} from 'three';
import { ScreenPass } from './screen-pass.js';
import shader from './shaders/far-clouds.glsl?raw';

const SIZE = 1024;
const tiling = { format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping, magFilter: LinearFilter, depthBuffer: false };

export async function paintFarClouds(renderer) {
  const heights = new WebGLRenderTarget(SIZE, SIZE, { ...tiling, type: HalfFloatType });
  const picture = new WebGLRenderTarget(SIZE, SIZE, { ...tiling, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
  const uniforms = { heights: { value: null }, turn: { value: 0 } };
  const painter = new ScreenPass({ shader, uniforms });
  await painter.prepare(renderer);
  painter.draw(renderer, heights);
  uniforms.heights.value = heights.texture;
  uniforms.turn.value = 1;
  painter.draw(renderer, picture);
  heights.dispose();
  painter.dispose();
  return picture.texture;
}
