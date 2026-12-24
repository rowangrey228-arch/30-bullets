// Paints the clouds that are too far away to fly through, once at the start. See far-clouds.glsl.
import { LinearFilter, LinearMipmapLinearFilter, RepeatWrapping, RGBAFormat, WebGLRenderTarget } from 'three';
import { ScreenPass } from './screen-pass.js';
import shader from './shaders/far-clouds.glsl?raw';

export async function paintFarClouds(renderer) {
  const picture = new WebGLRenderTarget(1024, 1024, {
    format: RGBAFormat, wrapS: RepeatWrapping, wrapT: RepeatWrapping,
    magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  const painter = new ScreenPass({ shader });
  await painter.prepare(renderer);
  painter.draw(renderer, picture);
  painter.dispose();
  return picture.texture;
}
