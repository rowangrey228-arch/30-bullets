// How the sun and the sky light the clouds, as far as it can be worked out
// ahead of drawing them.
export class CloudLight {
  /** `shape` is a CloudShape: where there is cloud. */
  constructor(shared, shape) {
    this.shared = shared;
    this.shape = shape;
    // Whatever clouds.glsl needs from here, by name.
    this.uniforms = {};
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  async prepare() {}

  /** Before the clouds are drawn, in every frame in which they are in view. */
  draw() {}
}
