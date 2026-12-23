// The galaxy. Its picture is painted once and then only turned and tilted, so
// it can be as detailed as we like without slowing anything down.
import { LinearFilter, LinearMipmapLinearFilter, WebGLRenderTarget } from 'three';
import { galaxy as colors } from './galaxy-colors.js';
import { WINDING } from './placing.js';
import { ScreenPass } from './screen-pass.js';
import discShader from './shaders/disc.glsl?raw';

export const discDefines = { WINDING: WINDING.toFixed(3), MIDDLE: '0.84', SQUEEZE: '0.44' };
const TILES = 8;                // the picture is painted in 8 x 8 parts, a few per frame

export class GalaxyPainter {
  constructor(size) {
    this.next = 0;
    this.picture = new WebGLRenderTarget(size, size, {
      magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4,
    });
    this.picture.scissorTest = true;
    this.paint = new ScreenPass({
      shader: discShader,
      defines: discDefines,
      uniforms: Object.fromEntries(['oldStars', 'youngStars', 'discGlow', 'redGas'].map((name) => [name, { value: colors[name] }])),
    });
  }

  prepare(renderer) {
    return this.paint.prepare(renderer);
  }

  /** Paints a little more. While the visitor is still in the sky, there is time. */
  work(renderer, tiles = 1) {
    const { picture } = this;
    const size = picture.width / TILES;
    const last = TILES * TILES;
    for (let i = 0; i < tiles && this.next < last; i += 1) {
      picture.scissor.set((this.next % TILES) * size, Math.floor(this.next / TILES) * size, size, size);
      // The smaller copies used for a distant galaxy are made after the last part.
      picture.texture.mipmapsAutoUpdate = this.next === last - 1;
      this.paint.draw(renderer, picture);
      this.next += 1;
      if (this.next === last) this.paint.dispose();
    }
  }

  finish(renderer) {
    this.work(renderer, Infinity);
  }
}

/** Writes the two sides of the disc and the way it faces into `turn`, after turning by `angle`. */
export function turnGalaxy({ side, up, facing }, angle, turn) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const row = (i) => [side[i] * c + up[i] * s, up[i] * c - side[i] * s, facing[i]];
  return turn.set(...row(0), ...row(1), ...row(2));
}
