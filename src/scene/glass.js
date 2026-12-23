// The panel of frosted glass that hangs behind the letters of the title. What stays
// the same is drawn once: the fog, and where the letters keep the sun away. What is
// behind the panel is blurred again for every frame.
import {
  AddEquation, BufferAttribute, CustomBlending, DataTexture, GLSL3, HalfFloatType, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Matrix3, MaxEquation, Mesh, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera,
  RawShaderMaterial, RedFormat, SrcAlphaFactor, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget, ZeroFactor,
} from 'three';
import settings from '../../settings.js';
import { freeze } from './glass-ice.js';
import { condense, runDown } from './glass-water.js';
import { repeatable } from './placing.js';
import { ScreenPass } from './screen-pass.js';
import behindShader from './shaders/glass-behind.glsl?raw';
import blurShader from './shaders/glass-blur.glsl?raw';
import dropVertexShader from './shaders/glass-drops-vertex.glsl?raw';
import dropShader from './shaders/glass-drops.glsl?raw';
import filmShader from './shaders/glass-film.glsl?raw';
import glowShader from './shaders/glass-glow.glsl?raw';
import iceVertexShader from './shaders/glass-ice-vertex.glsl?raw';
import iceShader from './shaders/glass-ice.glsl?raw';
import moonShader from './shaders/moon.glsl?raw';
import nightStarsShader from './shaders/night-stars.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';
import titleShader from './shaders/title.glsl?raw';

// All lengths count in letter heights, like in the shaders.
const ROOM = 0.6;              // from the letters to the edge of the panel
const AIR = 0.035;             // at least this much of the screen stays free on both sides
const FROST = 0.036;           // how fine the blurred copies are. The coarser, the stronger the blur
const MILK = 0.10;
const GLOW = 0.02;             // how fine the picture of the letters' light is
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
    this.glow = target();
    this.uniforms = {
      glassAt: { value: new Vector2() },
      glassHalf: { value: new Vector2(1, 1) },
      glassBack: { value: new Matrix3() },
      glassClear: { value: this.clear.texture },
      glassFrost: { value: this.frost[0].texture },
      glassMilk: { value: this.milk[0].texture },
      glassWater: { value: this.water.texture },
      glassGlow: { value: this.glow.texture },
      glassFine: { value: 1 },
      glassWet: { value: null },
      glassIcy: { value: null },
      glassGrain: { value: 0 },
      glassLight: { value: new Vector3() },
    };
    const all = { ...shared, ...this.uniforms };
    this.pixels = { value: new Vector2(1, 1) };
    this.picture = { value: null };
    this.stride = { value: new Vector2() };
    this.passes = {
      behind: new ScreenPass({ shader: put({ sky: skyShader, moon: moonShader, 'night-stars': nightStarsShader }, behindShader), uniforms: { ...all, pixels: this.pixels } }),
      blur: new ScreenPass({ shader: blurShader, uniforms: { picture: this.picture, stride: this.stride } }),
      film: new ScreenPass({ shader: filmShader, uniforms: all }),
      glow: new ScreenPass({ shader: put({ sky: skyShader, title: titleShader }, glowShader), uniforms: all }),
    };
    const layer = (vertexShader, fragmentShader, alpha) => new Mesh(new InstancedBufferGeometry(), new RawShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader, uniforms: all, depthTest: false, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, ...alpha,
    }));
    // Ice and drops cover the shapes below them. In alpha, ice only adds, and drops only take the fog away.
    this.ice = layer(iceVertexShader, iceShader, { blendEquationAlpha: MaxEquation, blendSrcAlpha: OneFactor, blendDstAlpha: OneFactor });
    this.drops = layer(dropVertexShader, dropShader, { blendSrcAlpha: ZeroFactor, blendDstAlpha: OneMinusSrcAlphaFactor });
    fill(this.ice, new Float32Array(8), 'blade');
    fill(this.drops, new Float32Array(8), 'drop');
    this.uniforms.glassWet.value = map({ picture: new Uint8Array(1), columns: 1, rows: 1 });
    this.uniforms.glassIcy.value = map({ picture: new Uint8Array(1), columns: 1, rows: 1 });
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  prepare(renderer) {
    return Promise.all([...Object.values(this.passes).map((pass) => pass.prepare(renderer)), ...[this.ice, this.drops].map((layer) => renderer.compileAsync(layer, camera))]);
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
    this.glow.setSize(Math.round((x * 2) / GLOW), Math.round((y * 2) / GLOW));
    const grain = Math.sqrt(letter / 220) / letter;
    glassGrain.value = grain;
    // First water ran down the glass, then ice grew in some spots. The rest of the glass stays wet and fogged.
    const panel = { width: x * 2, height: y * 2, grain, random: repeatable(7) };
    const drips = runDown({ ...panel, hidden: (across, up) => box.letterAt(across + box.x, up + box.y) });
    const { blades, cover } = freeze({ ...panel, amount: settings.night.frost });
    const { spots, patches } = condense({ ...panel, drips, icy: cover.at });
    fill(this.ice, blades, 'blade');
    fill(this.drops, spots, 'drop');
    for (const [name, picture] of [['glassWet', patches], ['glassIcy', cover]]) {
      this.uniforms[name].value.dispose();
      this.uniforms[name].value = map(picture);
    }
    this.stale = true;
  }

  /** Before the final picture is put together, in every frame in which the title is in view. */
  draw(renderer) {
    const { behind, film, glow } = this.passes;
    if (this.stale) {
      this.stale = false;
      this.water.texture.mipmapsAutoUpdate = false;
      film.draw(renderer, this.water);
      renderer.render(this.drops, camera);
      this.water.texture.mipmapsAutoUpdate = true;
      renderer.render(this.ice, camera);
      glow.draw(renderer, this.glow);
    }
    // The letters say how brightly they glow. Until they do, it is a cold white.
    const { titleGlow } = this.shared;
    if (titleGlow) this.uniforms.glassLight.value.copy(titleGlow.value);
    else this.uniforms.glassLight.value.set(1.35, 1.45, 1.5).multiplyScalar(settings.night.letterGlow);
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

/** Puts these parts where the shader asks for them. */
function put(parts, shader) {
  return Object.entries(parts).reduce((whole, [name, part]) => whole.replace(`#include ${name}`, () => part), shader);
}

/** Gives a layer its shapes: eight numbers for each, of which the shader calls the first four `name` and the others `form`. */
function fill(layer, numbers, name) {
  const each = new InstancedInterleavedBuffer(numbers, 8);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute(name, new InterleavedBufferAttribute(each, 4, 0));
  geometry.setAttribute('form', new InterleavedBufferAttribute(each, 4, 4));
  geometry.instanceCount = numbers.length / 8;
  layer.geometry.dispose();
  layer.geometry = geometry;
  layer.frustumCulled = false;
}

/** A small picture with one number for each place, for the shaders. */
function map({ picture, columns, rows }) {
  const texture = new DataTexture(picture, columns, rows, RedFormat, UnsignedByteType);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return texture;
}

function target(options) {
  return new WebGLRenderTarget(1, 1, { type: HalfFloatType, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false, ...options });
}
