// How the sun and the sky light the clouds, worked out ahead of drawing them.
// The space around the camera's way is divided into cells, small ones near the
// camera and large ones far away. Every cell knows how much sun reaches it, and
// how much light the clouds around it pass on. While the clouds drift, a few
// slices of the block are worked out anew in every frame.
import {
  HalfFloatType, LinearFilter, NearestFilter, RGBAFormat, Vector2, Vector4, WebGL3DRenderTarget, WebGLRenderTarget,
} from 'three';
import { cameraAt, lookAlong } from './camera.js';
import { ScreenPass } from './screen-pass.js';
import lightShader from './shaders/cloud-light.glsl?raw';
import shapeShader from './shaders/cloud-shape.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';

const CELLS = { x: 96, y: 48, z: 96 };
const AT_ONCE = 8;         // slices worked out together at the start: one part of the work
const PER_FRAME = 2;       // and in every frame after that
const ROUNDS = 4;          // how often the clouds pass the light on to each other at the start
const STALE = 0.12;        // once the clouds have drifted this far unseen, everything is worked out anew:
const AHEAD = 2;           // so many parts in every frame while the mist still hides the clouds, or else all at once
const FARTHEST = 70;       // as far as clouds are drawn
const DEEPEST = 0.75;      // deeper down no cloud is left
const MARGIN = 0.7;        // the light is also looked up a little beside what is in view

const FIRST_GUESS = 0;
const PASS_ON = 1;
const REFRESH = 2;

const storeShader = `
  precision highp float;
  uniform sampler2D desk;
  uniform float row;
  out vec4 cell;
  void main() {
    vec4 found = texelFetch(desk, ivec2(gl_FragCoord.xy + vec2(0.0, row)), 0);
    // "Not a number" fails every comparison. One such cell would pass it on to all the others.
    cell = dot(abs(found), vec4(1.0)) < 1e6 ? found : vec4(0.0);
  }`;

export class CloudLight {
  /** `shape` is a CloudShape: where there is cloud. */
  constructor(shared, shape) {
    this.shared = shared;
    this.block = new WebGL3DRenderTarget(CELLS.x, CELLS.y, CELLS.z, {
      type: HalfFloatType, format: RGBAFormat, magFilter: LinearFilter, minFilter: LinearFilter, depthBuffer: false,
    });
    // A block can't be read and written at the same time, so the slices are worked out beside it.
    this.desk = new WebGLRenderTarget(CELLS.x, CELLS.y * AT_ONCE, {
      type: HalfFloatType, format: RGBAFormat, magFilter: NearestFilter, minFilter: NearestFilter, depthBuffer: false,
    });
    // Whatever clouds.glsl needs from here, by name.
    this.uniforms = {
      lit: { value: this.block.texture },
      block: { value: new Vector4() },
    };
    this.work = new ScreenPass({
      shader: lightShader.replace('#include sky', skyShader).replace('#include shape', shapeShader),
      uniforms: { ...shared, ...shape.uniforms, ...this.uniforms, first: { value: 0 }, task: { value: 0 } },
      defines: { CELLS: `ivec3(${CELLS.x}, ${CELLS.y}, ${CELLS.z})` },
    });
    this.store = new ScreenPass({ shader: storeShader, uniforms: { desk: { value: this.desk.texture }, row: { value: 0 } } });
    this.next = 0;
    this.done = 0;           // how many parts of the work from the start are done
    this.width = 0;
    this.workedOutAt = new Vector2();
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  async prepare(renderer) {
    renderer.initRenderTarget(this.block);
    renderer.initRenderTarget(this.desk);
    await Promise.all([this.work.prepare(renderer), this.store.prepare(renderer)]);
  }

  /**
   * Before the clouds are drawn, and also while the mist still hides them. Then there is time to work
   * ahead in many small parts, so that the picture never stops when the clouds come back into view.
   */
  draw(renderer, inView = true) {
    const { lens, drift } = this.shared;
    if (lens.value.x !== this.width || this.workedOutAt.distanceTo(drift.value) > STALE) {
      this.width = lens.value.x;
      this.uniforms.block.value.copy(blockFor(lens.value));
      this.done = 0;
    }
    this.workedOutAt.copy(drift.value);
    const round = CELLS.z / AT_ONCE;
    const parts = round * (1 + ROUNDS);
    if (this.done === parts) {
      this.workOut(renderer, REFRESH, this.next, PER_FRAME);
      this.next = (this.next + PER_FRAME) % CELLS.z;
      return;
    }
    const until = inView ? parts : Math.min(this.done + AHEAD, parts);
    for (; this.done < until; this.done += 1) {
      this.workOut(renderer, this.done < round ? FIRST_GUESS : PASS_ON, (this.done % round) * AT_ONCE, AT_ONCE);
    }
  }

  workOut(renderer, task, first, count) {
    this.work.uniforms.task.value = task;
    this.work.uniforms.first.value = first;
    this.desk.viewport.set(0, 0, CELLS.x, CELLS.y * count);
    this.work.draw(renderer, this.desk);
    for (let i = 0; i < count; i += 1) {
      this.store.uniforms.row.value = i * CELLS.y;
      this.store.draw(renderer, this.block, first + i);
    }
  }
}

/**
 * How the block lies in space so that everything the camera ever sees is inside it:
 * where it begins (z), how fast it gets wider, how wide it begins, and how its
 * slices are spread. clouds.glsl and cloud-light.glsl use these four numbers.
 */
export function blockFor(lens) {
  const front = Math.max(...depths().map((at) => cameraAt(at).eye.z)) + MARGIN;
  let beside = 0;
  for (const { x, z } of spotsInView(lens)) beside = Math.max(beside, Math.abs(x) - lens.x * (front - z));
  return new Vector4(front, lens.x, beside + MARGIN, 1 / Math.log(1 + (front + FARTHEST) / NEARNESS));
}

/** The corners of the picture, from close by to far away, at every depth. */
export function* spotsInView(lens) {
  for (const at of depths()) {
    const camera = cameraAt(at);
    const look = lookAlong(camera);
    for (const [side, up] of [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]]) {
      const ray = camera.eye.clone().set(side * lens.x, up * lens.y, 1).applyMatrix3(look).normalize();
      for (let t = 0.05; t < FARTHEST; t *= 1.15) {
        const spot = camera.eye.clone().addScaledVector(ray, t);
        if (spot.y < FLOOR) break;
        yield spot;
      }
    }
  }
}

function depths() {
  return Array.from({ length: 26 }, (_, i) => (DEEPEST * i) / 25);
}

/** These two are in the shaders already. */
function numberIn(shader, name) {
  return Number(new RegExp(`float ${name} = (-?[\\d.]+)`).exec(shader)[1]);
}
const FLOOR = numberIn(shapeShader, 'FLOOR');
const NEARNESS = numberIn(lightShader, 'NEARNESS');
