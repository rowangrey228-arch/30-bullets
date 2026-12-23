// The panel of frosted glass that hangs behind the letters of the title.
export class Glass {
  /** `shared` are the values every part of the scene can use. The title's own are among them. */
  constructor(shared) {
    this.shared = shared;
    // Whatever glass.glsl needs, by name.
    this.uniforms = {};
  }

  /** Lets the graphics card prepare the programs without holding up the page. */
  async prepare() {}

  /** After the title has found its size. Width and height in pixels of the page, ratio = screen pixels for each. */
  setSize() {}

  /** Before the final picture is put together, in every frame in which the title is in view. */
  draw() {}
}
