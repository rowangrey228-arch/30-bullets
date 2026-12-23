// The stars you can push around. Their movement is worked out on the graphics
// card: one small picture holds how far each star is from home and how fast it moves.
import {
  BufferGeometry, CustomBlending, DataTexture, FloatType, GLSL3, HalfFloatType, NearestFilter, OneFactor,
  OrthographicCamera, Points, RawShaderMaterial, RGBAFormat, Vector2, WebGLRenderTarget,
} from 'three';
import { starColors } from './colors.js';
import { ScreenPass } from './screen-pass.js';
import homeShader from './shaders/star-home.glsl?raw';
import moveShader from './shaders/star-move.glsl?raw';
import drawVertex from './shaders/star-draw-vertex.glsl?raw';
import drawFragment from './shaders/star-draw.glsl?raw';

const FAR = 10;
const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

export class Stars {
  constructor(shared, most) {
    const side = Math.ceil(Math.sqrt(most));
    const { homes, looks } = makeStars(side, most);
    this.before = target(side);
    this.after = target(side);
    this.uniforms = {
      ...shared,
      homes: { value: homes },
      looks: { value: looks },
      moved: { value: null },
      travel: { value: 0 },
      spin: { value: 0 },
      sway: { value: new Vector2() },
      count: { value: most },
      pixel: { value: 1 },
    };
    this.move = new ScreenPass({
      shader: moveShader.replace('#include home', homeShader),
      uniforms: {
        ...this.uniforms,
        before: { value: null },
        cursor: { value: new Vector2(9, 9) },
        push: { value: 0 },
        seconds: { value: 0 },
      },
    });
    const geometry = new BufferGeometry();
    geometry.setDrawRange(0, most);
    this.points = new Points(geometry, new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: drawVertex.replace('#include home', homeShader),
      fragmentShader: drawFragment,
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: CustomBlending,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    }));
    this.points.frustumCulled = false;
  }

  prepare(renderer) {
    return Promise.all([this.move.prepare(renderer), renderer.compileAsync(this.points, camera)]);
  }

  /** Lets the springs work for a moment. */
  step(renderer, { cursor, push, seconds }) {
    [this.before, this.after] = [this.after, this.before];
    const { uniforms } = this.move;
    uniforms.before.value = this.before.texture;
    uniforms.cursor.value.copy(cursor);
    uniforms.push.value = push;
    uniforms.seconds.value = seconds;
    this.move.draw(renderer, this.after);
    this.uniforms.moved.value = this.after.texture;
  }

  draw(renderer) {
    renderer.setRenderTarget(null);
    renderer.render(this.points, camera);
  }
}

function target(side) {
  return new WebGLRenderTarget(side, side, {
    type: HalfFloatType, format: RGBAFormat, magFilter: NearestFilter, minFilter: NearestFilter, depthBuffer: false,
  });
}

function makeStars(side, most) {
  const homes = new Float32Array(side * side * 4);
  const looks = new Uint8Array(side * side * 4);
  const random = repeatable(30);
  for (let i = 0; i < most; i += 1) {
    const inGalaxy = i % 5 < 2;
    homes.set(inGalaxy ? inTheGalaxy(random) : inTheOpen(random), i * 4);
    // Many small stars, few big ones.
    const size = Math.min(0.28 + 0.16 * random() ** -0.42, 1.6);
    const color = starColors[Math.floor(random() ** (inGalaxy ? 0.8 : 1.1) * starColors.length)];
    const bright = 0.35 + 0.65 * random() ** 1.5;
    looks.set([...color.map((part) => part * bright * 255), size * 0.6 * 255], i * 4);
  }
  return { homes: data(homes, side, FloatType), looks: data(looks, side) };
}

/** A spot in a cone that starts at the camera and is wide enough for the whole screen. */
function inTheOpen(random) {
  const z = FAR * Math.cbrt(random());
  const angle = random() * Math.PI * 2;
  const out = z * Math.sqrt(random());
  return [Math.cos(angle) * out, Math.sin(angle) * out, z, 0];
}

/** A spot in the disc of the galaxy, mostly in the arms. */
function inTheGalaxy(random) {
  const out = Math.min(-Math.log(1 - random() * 0.95) * 0.30 + 0.05, 1.05);
  const arm = random() < 0.5 ? 0 : Math.PI;
  const loose = (random() + random() + random() - 1.5) * (random() < 0.75 ? 0.9 : 4);
  const angle = 3.4 * Math.log(out + 0.03) + arm + loose;
  const height = (random() + random() - 1) * 0.05;
  return [Math.cos(angle) * out, Math.sin(angle) * out, height, 1];
}

function data(array, side, type) {
  const texture = new DataTexture(array, side, side, RGBAFormat, type);
  texture.needsUpdate = true;
  return texture;
}

/** Random numbers that are the same on every visit. */
function repeatable(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
