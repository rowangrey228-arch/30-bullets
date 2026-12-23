// The panel of frosted glass that hangs behind the letters of the title. Such glass lets light through but no
// shapes, so for every frame what is behind the panel is drawn very small and blurred, once a little and once a lot.
import { HalfFloatType, LinearFilter, Matrix3, Vector2, WebGLRenderTarget } from 'three';
import settings from '../../settings.js';
import { cameraAt } from './camera.js';
import { ScreenPass } from './screen-pass.js';
import behindShader from './shaders/glass-behind.glsl?raw';
import blurShader from './shaders/glass-blur.glsl?raw';
import moonShader from './shaders/moon.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';

// All lengths count in letter heights, like in the shaders.
const ROOM = 0.6;                    // from the letters to the edge of the panel
const AIR = 0.035;                   // at least this much of the screen stays free on both sides
const FINE = [0.06, 0.16, 0.45];     // the size of one pixel in each of the blurred pictures. The larger, the softer

export class Glass {
  /** `shared` are the values every part of the scene can use. The title's own are among them. */
  constructor(shared) {
    this.shared = shared;
    this.clear = target();
    this.blurred = FINE.map(() => [target(), target()]);
    this.uniforms = {
      glassAt: { value: new Vector2() },
      glassHalf: { value: new Vector2(1, 1) },
      glassBack: { value: new Matrix3() },
      glassSoft: { value: this.blurred[1][0].texture },
      glassSofter: { value: this.blurred[2][0].texture },
      glassMilk: { value: settings.night.frost },
    };
    this.picture = { value: null };
    this.stride = { value: new Vector2() };
    this.behind = new ScreenPass({
      shader: behindShader.replace('#include sky', () => skyShader).replace('#include moon', () => moonShader),
      uniforms: shared,
    });
    this.blur = new ScreenPass({ shader: blurShader, uniforms: { picture: this.picture, stride: this.stride } });
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  prepare(renderer) {
    return Promise.all([this.behind, this.blur].map((pass) => pass.prepare(renderer)));
  }

  /** After the title has found its size. Width and height of the page in pixels. */
  setSize(width, height) {
    const { lens, letters, titleAt, titleSize, titleLetter } = this.shared;
    const box = boxAround(letters.value, titleSize.value);

    // On a narrow screen the panel would reach past the sides, so it gets less room there.
    const away = (cameraAt(0).eye.z - titleAt.value.z) / titleLetter.value;   // from the camera on the first screen
    const widest = lens.value.x * away * (1 - AIR * 2) - Math.abs(box.x);
    const room = Math.min(ROOM, Math.max(widest - box.width / 2, 0.1));
    this.uniforms.glassAt.value.set(box.x, box.y);
    this.uniforms.glassHalf.value.set(box.width / 2 + room, box.height / 2 + room);

    const letter = height / (2 * lens.value.y * away);     // on the first screen, in pixels of the page
    const size = (fine) => [width, height].map((side) => Math.ceil(side / letter / fine));
    this.clear.setSize(...size(FINE[0]));
    this.blurred.forEach((pair, i) => pair.forEach((each) => each.setSize(...size(FINE[i]))));
  }

  /** Before the final picture is put together, in every frame in which the title is in view. */
  draw(renderer) {
    this.uniforms.glassBack.value.copy(this.shared.look.value).invert();
    this.behind.draw(renderer, this.clear);
    let from = this.clear;
    for (const [to, between] of this.blurred) {
      // Twice across and twice down, so that not even the bright edge of the moon leaves a trace.
      for (const source of [from, to]) {
        this.smear(renderer, source, between, 1 / to.width, 0);
        this.smear(renderer, between, to, 0, 1 / to.height);
      }
      from = to;
    }
  }

  smear(renderer, from, to, across, down) {
    this.picture.value = from.texture;
    this.stride.value.set(across, down);
    this.blur.draw(renderer, to);
  }
}

const HALF = 0x3800;           // one half, the way the picture of the letters stores it

/** Where the letters really are inside their picture: the middle and the size. */
function boxAround({ image }, size) {
  const { data, width, height } = image;
  let [left, right, low, high] = [width, 0, height, 0];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (data[(y * width + x) * 2] < HALF) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < low) low = y;
      if (y > high) high = y;
    }
  }
  const unit = size.x / width;
  return {
    x: ((left + right + 1) / 2 - width / 2) * unit,
    y: ((low + high + 1) / 2 - height / 2) * unit,
    width: (right - left + 1) * unit,
    height: (high - low + 1) * unit,
  };
}

function target() {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false });
}
