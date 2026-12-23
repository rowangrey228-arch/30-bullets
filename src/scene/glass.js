// The panel of frosted glass that hangs behind the letters of the title. What stays
// the same is drawn once: the fog, and where the letters keep the sun away. What is
// behind the panel is blurred again for every frame.
import {
  AddEquation, BufferAttribute, CustomBlending, DataTexture, GLSL3, HalfFloatType, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix3, Mesh, OneMinusSrcAlphaFactor, OrthographicCamera,
  RawShaderMaterial, RedFormat, SrcAlphaFactor, UnsignedByteType, Vector2, WebGLRenderTarget, ZeroFactor,
} from 'three';
import { condense, NUMBERS } from './glass-water.js';
import { repeatable } from './placing.js';
import { ScreenPass } from './screen-pass.js';
import behindShader from './shaders/glass-behind.glsl?raw';
import blurShader from './shaders/glass-blur.glsl?raw';
import dropVertexShader from './shaders/glass-drops-vertex.glsl?raw';
import dropShader from './shaders/glass-drops.glsl?raw';
import filmShader from './shaders/glass-film.glsl?raw';
import shadeShader from './shaders/glass-shade.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';
import titleShader from './shaders/title.glsl?raw';

// All lengths count in letter heights, like in the shaders.
const ROOM = 0.34;             // from the letters to the edge of the panel
const AIR = 0.035;             // at least this much of the screen stays free on both sides
const FROST = 0.036;           // how fine the blurred copies are. The coarser, the stronger the blur
const MILK = 0.10;
const SHADE = 0.012;           // how fine the shadow of the letters is
const MOST_WATER = 4e6;        // pixels in the picture of the fog

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class Glass {
  /** `shared` are the values every part of the scene can use. The title's own are among them. */
  constructor(shared) {
    this.shared = shared;
    this.clear = target();
    this.frost = [target(), target()];
    this.milk = [target(), target()];
    this.water = target({ type: UnsignedByteType, minFilter: LinearMipmapLinearFilter, generateMipmaps: true });
    this.shade = target({ type: UnsignedByteType });
    this.uniforms = {
      glassAt: { value: new Vector2() },
      glassHalf: { value: new Vector2(1, 1) },
      glassBack: { value: new Matrix3() },
      glassClear: { value: this.clear.texture },
      glassFrost: { value: this.frost[0].texture },
      glassMilk: { value: this.milk[0].texture },
      glassWater: { value: this.water.texture },
      glassShade: { value: this.shade.texture },
      glassFine: { value: 1 },
      glassWet: { value: null },
      glassGrain: { value: 0 },
    };
    const all = { ...shared, ...this.uniforms };
    this.pixels = { value: new Vector2(1, 1) };
    this.picture = { value: null };
    this.stride = { value: new Vector2() };
    this.passes = {
      behind: new ScreenPass({ shader: behindShader.replace('#include sky', skyShader), uniforms: { ...all, pixels: this.pixels } }),
      blur: new ScreenPass({ shader: blurShader, uniforms: { picture: this.picture, stride: this.stride } }),
      film: new ScreenPass({ shader: filmShader, uniforms: all }),
      shade: new ScreenPass({ shader: shadeShader.replace('#include sky', skyShader).replace('#include title', titleShader), uniforms: all }),
    };
    this.drops = new Mesh(new InstancedBufferGeometry(), new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: dropVertexShader,
      fragmentShader: dropShader,
      uniforms: all,
      depthTest: false,
      depthWrite: false,
      // The color covers what was there. Alpha only takes fog away.
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: SrcAlphaFactor,
      blendDst: OneMinusSrcAlphaFactor,
      blendSrcAlpha: ZeroFactor,
      blendDstAlpha: OneMinusSrcAlphaFactor,
    }));
    this.drops.frustumCulled = false;
    this.wet({ spots: new Float32Array(NUMBERS), patches: { picture: new Uint8Array(1), columns: 1, rows: 1 } });
  }

  /** Takes over the water from glass-water.js. */
  wet({ spots, patches }) {
    const each = new InstancedInterleavedBuffer(spots, NUMBERS);
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.setAttribute('drop', new InterleavedBufferAttribute(each, 4, 0));
    geometry.setAttribute('form', new InterleavedBufferAttribute(each, 4, 4));
    geometry.instanceCount = spots.length / NUMBERS;
    this.drops.geometry.dispose();
    this.drops.geometry = geometry;

    const { glassWet } = this.uniforms;
    glassWet.value?.dispose();
    glassWet.value = new DataTexture(patches.picture, patches.columns, patches.rows, RedFormat, UnsignedByteType);
    glassWet.value.magFilter = LinearFilter;
    glassWet.value.minFilter = LinearFilter;
    glassWet.value.unpackAlignment = 1;
    glassWet.value.needsUpdate = true;
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  prepare(renderer) {
    return Promise.all([...Object.values(this.passes).map((pass) => pass.prepare(renderer)), renderer.compileAsync(this.drops, camera)]);
  }

  /** After the title has found its size. Width and height in pixels of the page, ratio = screen pixels for each. */
  setSize(width, height, ratio) {
    const { lens, eye, letters, titleAt, titleSize, titleLetter } = this.shared;
    const { glassAt, glassHalf, glassFine, glassGrain } = this.uniforms;
    const box = boxAround(letters.value, titleSize.value);

    // On a narrow screen the panel would reach past the sides, so it gets less room there.
    const away = (eye.value.z - titleAt.value.z) / titleLetter.value;
    const widest = lens.value.x * away * (1 - AIR * 2) - Math.abs(box.x);
    const room = Math.min(ROOM, Math.max(widest - box.width / 2, 0.1));
    glassAt.value.set(box.x, box.y);
    glassHalf.value.set(box.width / 2 + room, box.height / 2 + room);

    // One letter height on the first screen, in pixels of the page.
    const letter = height / (2 * lens.value.y * away);
    const screen = [width / letter, height / letter];
    this.clear.setSize(...screen.map((side) => Math.round((side * 2) / FROST)));
    this.frost.forEach((each) => each.setSize(...screen.map((side) => Math.round(side / FROST))));
    this.milk.forEach((each) => each.setSize(...screen.map((side) => Math.round(side / MILK))));

    const { x, y } = glassHalf.value;
    glassFine.value = Math.min(letter * Math.max(ratio, 2), Math.sqrt(MOST_WATER / (x * y * 4)));
    this.water.setSize(Math.round(x * 2 * glassFine.value), Math.round(y * 2 * glassFine.value));
    this.shade.setSize(Math.round((x * 2) / SHADE), Math.round((y * 2) / SHADE));
    const grain = Math.sqrt(letter / 220) / letter;
    glassGrain.value = grain;
    this.wet(condense({
      width: x * 2, height: y * 2, grain, random: repeatable(7), hidden: (across, up) => box.letterAt(across + box.x, up + box.y),
    }));
    this.stale = true;
  }

  /** Before the final picture is put together, in every frame in which the title is in view. */
  draw(renderer) {
    const { behind, film, shade } = this.passes;
    if (this.stale) {
      this.stale = false;
      this.water.texture.mipmapsAutoUpdate = false;
      film.draw(renderer, this.water);
      this.water.texture.mipmapsAutoUpdate = true;
      renderer.render(this.drops, camera);
      shade.draw(renderer, this.shade);
    }
    this.uniforms.glassBack.value.copy(this.shared.look.value).invert();
    this.pixels.value.set(this.clear.width, this.clear.height);
    behind.draw(renderer, this.clear);
    this.blur(renderer, this.clear, this.frost);
    this.blur(renderer, this.frost[0], this.milk);
  }

  /** Blurs `from` into the first of two pictures of the same size. The second one is only needed on the way. */
  blur(renderer, from, [to, between]) {
    const { blur } = this.passes;
    for (const source of [from, to]) {
      this.picture.value = source.texture;
      this.stride.value.set(1 / to.width, 0);
      blur.draw(renderer, between);
      this.picture.value = between.texture;
      this.stride.value.set(0, 1 / to.height);
      blur.draw(renderer, to);
    }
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
    /** Whether a letter covers this spot, counted from the middle of their picture. */
    letterAt(across, up) {
      const column = Math.round(across / unit + width / 2);
      const row = Math.round(up / unit + height / 2);
      return column >= 0 && column < width && row >= 0 && row < height && data[(row * width + column) * 2] >= HALF;
    },
  };
}

function target(options) {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false, ...options });
}
