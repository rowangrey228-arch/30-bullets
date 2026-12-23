// Draws the clouds into a small picture and blends it with the frames before,
// so that few rays are enough for a fine, calm result.
import { HalfFloatType, Matrix3, Vector2, Vector3, Vector4, WebGLRenderTarget } from 'three';
import { SLOPE, WAY_DOWN } from './camera.js';
import { ScreenPass } from './screen-pass.js';
import skyShader from './shaders/sky.glsl?raw';
import cloudShader from './shaders/clouds.glsl?raw';
import smoothShader from './shaders/smooth.glsl?raw';

export class Clouds {
  constructor(shared, shapes) {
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
      steps: { value: 1 },
      sunSteps: { value: 1 },
      path: { value: WAY_DOWN },
      towers: { value: [new Vector4(), new Vector4(), new Vector4()] },
      thickness: { value: 11 },
      hazeReach: { value: 0.03 },
    };
    this.march = new ScreenPass({
      shader: cloudShader.replace('#include sky', skyShader),
      uniforms: this.uniforms,
      defines: { SLOPE: SLOPE.toFixed(3) },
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
    this.screen = { width, height };
    this.frame = 0;
    // Tall clouds left and right frame the title. On a narrow screen only their inner sides show.
    const wide = this.uniforms.lens.value.x;
    const aside = Math.max(0, 1.4 - wide * 2);
    const [left, right, middle] = this.uniforms.towers.value;
    left.set(-0.80 * wide * 7.4 - aside, -7.4, 3.9, 3.0);
    right.set(0.92 * wide * 8.2 + aside, -8.2, 3.5, 2.8);
    middle.set(-0.1 * wide * 15, -15, 3.0, 3.6);
  }

  /** `level` comes from quality.js. It can change at any time without a visible jump. */
  setLevel({ cloudRays, cloudSteps, sunSteps }) {
    this.rays = cloudRays;
    this.uniforms.steps.value = cloudSteps;
    this.uniforms.sunSteps.value = sunSteps;
  }

  draw(renderer) {
    // Always about the same number of rays, whatever the shape of the screen.
    const { width, height } = this.screen;
    const scale = Math.min(1, Math.sqrt(this.rays / (width * height)));
    const w = Math.round(width * scale);
    const h = Math.round(height * scale);
    this.fresh.setSize(w, h);
    this.earlier.setSize(w * 2, h * 2);

    const { pixels, nudge, turn, look, eye } = this.uniforms;
    const { earlier, earlierFront, keep, backBefore, eyeBefore } = this.smooth.uniforms;
    pixels.value.set(w, h);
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
