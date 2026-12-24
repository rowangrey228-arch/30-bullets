// Runs a small program for every pixel of a picture. Everything in the scene
// except the stars is drawn this way.
import {
  BufferAttribute, BufferGeometry, GLSL3, Mesh, NoBlending, OrthographicCamera, RawShaderMaterial,
} from 'three';

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

// One triangle big enough to cover the whole picture.
const cover = new BufferGeometry();
cover.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

const vertexShader = `
  in vec3 position;
  out vec2 uv;
  void main() {
    uv = position.xy * 0.5 + 0.5;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

export class ScreenPass {
  constructor({ shader, uniforms = {}, defines = {} }) {
    this.uniforms = uniforms;
    this.material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader,
      fragmentShader: shader,
      uniforms,
      defines,
      depthTest: false,
      depthWrite: false,
      blending: NoBlending,
    });
    this.mesh = new Mesh(cover, this.material);
    this.mesh.frustumCulled = false;
  }

  /** Lets the graphics card prepare the program without holding up the page. */
  prepare(renderer) {
    return renderer.compileAsync(this.mesh, camera);
  }

  /** Draws into `target`, or onto the page when `target` is null. */
  draw(renderer, target = null, layer = 0) {
    renderer.setRenderTarget(target, layer);
    renderer.render(this.mesh, camera);
  }

  dispose() {
    this.material.dispose();
  }
}
