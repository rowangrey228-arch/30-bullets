// Turns a coarse, grainy picture that is new in every frame into one fine, calm picture.
// Every frame brings only a few rays. They land at another spot each time, and what the
// frames before have seen moves along with the clouds, so together they fill in everything.
import { HalfFloatType, RedFormat, WebGLRenderTarget } from 'three';
import { ScreenPass } from './screen-pass.js';
import aroundShader from './shaders/around.glsl?raw';
import smoothShader from './shaders/smooth.glsl?raw';
import softenShader from './shaders/soften.glsl?raw';

export class CalmPicture {
  /** `rays` is the coarse picture and `distances` says how far away each ray has seen something. */
  constructor(shared, rays, distances) {
    this.around = target(2);
    this.result = memory();
    this.earlier = memory();
    this.known = false;
    const picture = { value: rays };
    this.look = new ScreenPass({ shader: aroundShader, uniforms: { rays: picture, distances: { value: distances } } });
    this.blend = new ScreenPass({
      shader: smoothShader.replace('#include soften', softenShader),
      uniforms: {
        ...shared,
        rays: picture,
        usual: { value: this.around.textures[0] },
        spread: { value: this.around.textures[1] },
        earlier: { value: null },
        frames: { value: null },
        known: { value: 0 },
      },
    });
  }

  prepare(renderer) {
    return Promise.all([this.look.prepare(renderer), this.blend.prepare(renderer)]);
  }

  /** `few` and `many` are the sizes of the coarse and the fine picture. */
  draw(renderer, few, many) {
    this.around.setSize(few.x, few.y);
    this.look.draw(renderer, this.around);

    [this.earlier, this.result] = [this.result, this.earlier];
    this.result.setSize(many.x, many.y);
    const { earlier, frames, known } = this.blend.uniforms;
    [earlier.value, frames.value] = this.earlier.textures;
    known.value = this.known ? 1 : 0;
    this.blend.draw(renderer, this.result);
    this.known = true;
  }

  /** Forgets the frames before. */
  restart() {
    this.known = false;
  }

  get picture() {
    return this.result.textures[0];
  }
}

export function target(count) {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, count });
}

/** The picture itself, and how many frames each of its pixels has seen. */
function memory() {
  const both = target(2);
  both.textures[1].format = RedFormat;
  return both;
}
