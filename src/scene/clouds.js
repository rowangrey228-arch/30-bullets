// Draws the clouds into a small picture and blends it with the frames before,
// so that few rays are enough for a fine, calm result.
import { HalfFloatType, Matrix3, Vector2, Vector3, WebGLRenderTarget } from 'three';
import { SLOPE, WAY_DOWN } from './journey.js';
import { ScreenPass } from './screen-pass.js';
import skyShader from './shaders/sky.glsl?raw';
import cloudShader from './shaders/clouds.glsl?raw';
import smoothShader from './shaders/smooth.glsl?raw';

export class Clouds {
  constructor(shared, shapes, level) {
    this.level = level;
    this.frame = 0;
    this.fresh = target(3);
    this.earlier = target(2);
    this.result = target(2);
    this.uniforms = {
      ...shared,
      shapes: { value: shapes },
      pixels: { value: new Vector2(1, 1) },
      nudge: { value: new Vector2() },
      turn: { value: 0 },
      path: { value: WAY_DOWN },
      thickness: { value: 11 },
      hazeReach: { value: 0.03 },
    };
    this.march = new ScreenPass({
      shader: cloudShader.replace('#include sky', skyShader),
      uniforms: this.uniforms,
      defines: { STEPS: level.cloudSteps, SUN_STEPS: level.sunSteps, SLOPE: SLOPE.toFixed(3) },
    });
    this.smooth = new ScreenPass({
      shader: smoothShader,
      uniforms: {
        fresh: { value: this.fresh.textures[0] },
        freshFront: { value: this.fresh.textures[1] },
        distances: { value: this.fresh.textures[2] },
        earlier: { value: null },
        earlierFront: { value: null },
        pixels: this.uniforms.pixels,
        nudge: this.uniforms.nudge,
        lens: shared.lens,
        look: shared.look,
        eye: shared.eye,
        backBefore: { value: new Matrix3() },
        eyeBefore: { value: new Vector3() },
        keep: { value: 0 },
      },
    });
  }

  prepare(renderer) {
    return Promise.all([this.march.prepare(renderer), this.smooth.prepare(renderer)]);
  }

  setSize(width, height) {
    // Always about the same number of rays, whatever the shape of the screen.
    const scale = Math.min(1, Math.sqrt(this.level.cloudPixels / (width * height)));
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    if (w === this.fresh.width && h === this.fresh.height) return;
    this.fresh.setSize(w, h);
    this.uniforms.pixels.value.set(w, h);
    this.earlier.setSize(w * 2, h * 2);
    this.result.setSize(w * 2, h * 2);
    this.frame = 0;
  }

  draw(renderer) {
    const { nudge, turn, look, eye } = this.uniforms;
    const { earlier, earlierFront, keep, backBefore, eyeBefore } = this.smooth.uniforms;
    nudge.value.set(spread(this.frame % 16, 2) - 0.5, spread(this.frame % 16, 3) - 0.5);
    turn.value = this.frame % 64;
    this.march.draw(renderer, this.fresh);

    [this.earlier, this.result] = [this.result, this.earlier];
    [earlier.value, earlierFront.value] = this.earlier.textures;
    // The first frames count equally. After that, new ones blend in slowly.
    keep.value = Math.min(1 - 1 / (this.frame + 1), 0.92);
    this.smooth.draw(renderer, this.result);
    backBefore.value.copy(look.value).invert();
    eyeBefore.value.copy(eye.value);
    this.frame += 1;
  }

  /** Forgets the frames before, for when the clouds come back into view. */
  restart() {
    this.frame = 0;
  }

  get picture() {
    return this.result;
  }
}

function target(count = 1) {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, count });
}

/** Numbers from 0 to 1 that fill the space evenly. */
function spread(index, base) {
  let result = 0;
  let size = 1;
  for (let i = index + 1; i > 0; i = Math.floor(i / base)) {
    size /= base;
    result += size * (i % base);
  }
  return result;
}
