// Draws the clouds: a few rays in every frame, blended into a fine, calm picture.
import { MathUtils, Matrix3, Vector2, Vector3 } from 'three';
import { CalmPicture, target } from './calm.js';
import { grainPicture } from './grain.js';
import { ScreenPass } from './screen-pass.js';
import skyShader from './shaders/sky.glsl?raw';
import cloudShader from './shaders/clouds.glsl?raw';
import colorsShader from './shaders/cloud-colors.glsl?raw';
import mistShader from './shaders/mist.glsl?raw';
import shapeShader from './shaders/cloud-shape.glsl?raw';

const FINE = 0.6;        // the finest detail that is drawn, in pixels of the finished picture
// Every frame the rays go through another spot of their blocks and begin a little later or
// earlier. Steps of these three sizes fill the space evenly, however many frames are added up.
const NEXT = [0.8191725133961645, 0.6710436067037893, 0.5497004779019703];
const EVEN = 8;          // the mist is so even that one pixel of it is enough for this many across and down

const withParts = (shader) => shader.replace('#include sky', skyShader)
  .replace('#include shape', shapeShader).replace('#include colors', colorsShader);

export class Clouds {
  /** `shape` is a CloudShape: where there is cloud. `light` is a CloudLight: what shines on it. */
  constructor(shared, shape, light) {
    this.shared = shared;
    this.shape = shape;
    this.light = light;
    this.frame = 0;
    this.few = new Vector2();
    this.many = new Vector2();
    this.screen = new Vector2();
    this.driftBefore = new Vector2();
    this.eyeBefore = new Vector3();
    this.fresh = target(3);
    this.mist = target(1);
    this.uniforms = {
      ...shared,
      ...shape.uniforms,
      ...light.uniforms,
      pixels: { value: this.few },
      nudge: { value: new Vector2() },
      finest: { value: new Vector2() },
      turn: { value: 0 },
      grains: { value: grainPicture() },
      steps: { value: 1 },
      mist: { value: this.mist.texture },
      rising: { value: false },
    };
    this.march = new ScreenPass({ shader: withParts(cloudShader), uniforms: this.uniforms });
    this.breathe = new ScreenPass({ shader: withParts(mistShader), uniforms: this.uniforms });
    const [all, front, distances] = this.fresh.textures;
    this.movement = { backBefore: { value: new Matrix3() }, moved: { value: new Vector3() }, flying: { value: 0 } };
    const { pixels, nudge } = this.uniforms;
    const { lens, look } = shared;
    const known = { pixels, nudge, lens, look, size: { value: this.many }, ...this.movement };
    this.all = new CalmPicture(known, all, distances);
    this.front = new CalmPicture(known, front, distances);
  }

  prepare(renderer) {
    return Promise.all([this.light, this.breathe, this.march, this.all, this.front].map((part) => part.prepare(renderer)));
  }

  setSize(width, height) {
    if (this.screen.x !== width || this.screen.y !== height) this.restart();
    this.screen.set(width, height);
  }

  /** `level` comes from quality.js. It can change at any time without a visible jump. */
  setLevel({ cloudRays, cloudPixels, cloudSteps }) {
    this.rays = cloudRays;
    this.most = cloudPixels;
    this.uniforms.steps.value = cloudSteps;
  }

  /** Draws the mist around the camera, and the clouds as long as they are `inView` behind it. */
  draw(renderer, inView) {
    // Always about the same number of rays and of finished pixels, whatever the shape of the screen.
    renderer.getDrawingBufferSize(this.many);
    const { x: width, y: height } = this.many;
    const whole = Math.min(1, Math.sqrt(this.most / (width * height)));
    this.many.multiplyScalar(whole).round();
    this.mist.setSize(Math.ceil(this.many.x / EVEN), Math.ceil(this.many.y / EVEN));
    this.breathe.draw(renderer, this.mist);
    this.light.draw(renderer, inView);
    if (!inView) return;

    this.few.set(width, height).multiplyScalar(Math.min(whole, Math.sqrt(this.rays / (width * height)))).round();
    this.fresh.setSize(this.few.x, this.few.y);

    const { nudge, turn, finest, eye, look, lens, drift, rising } = this.uniforms;
    const { moved, backBefore, flying } = this.movement;
    this.frame = (this.frame + 1) % 65536;
    const [across, down, begin] = NEXT.map((step) => (this.frame * step) % 1);
    nudge.value.set(across - 0.5, down - 0.5);
    turn.value = begin;
    finest.value.set((FINE * 2 * lens.value.y) / this.many.y, 0);
    moved.value.copy(eye.value).sub(this.eyeBefore);
    rising.value = moved.value.y > 0;
    // Falls slowly, so that the last trails are gone before the picture trusts its memory again.
    flying.value = Math.max(MathUtils.smoothstep(moved.value.length(), 0.002, 0.02), flying.value - 1 / 16);
    moved.value.x += drift.value.x - this.driftBefore.x;
    moved.value.z += drift.value.y - this.driftBefore.y;

    this.march.draw(renderer, this.fresh);
    this.all.draw(renderer, this.few, this.many);
    if (this.shared.titleShown.value > 0) this.front.draw(renderer, this.few, this.many);
    else this.front.restart();

    backBefore.value.copy(look.value).invert();
    this.eyeBefore.copy(eye.value);
    this.driftBefore.copy(drift.value);
  }

  /** Forgets the frames before, for when the clouds come back into view. */
  restart() {
    this.all.restart();
    this.front.restart();
  }

  /** All clouds, and only those in front of the title. */
  get picture() {
    return { textures: [this.all.picture, this.front.picture], width: this.many.x, height: this.many.y };
  }
}
