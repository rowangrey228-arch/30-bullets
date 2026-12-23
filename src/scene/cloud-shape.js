// What the shape of the clouds needs to know: the patterns it is made of and
// the way down for the camera.
import { WAY, WAY_TOP, WAY_WIDTH } from './camera.js';

export class CloudShape {
  constructor({ shapes }) {
    this.uniforms = {
      mass: { value: shapes.mass },
      shapes: { value: shapes.billows },
      fine: { value: shapes.fine },
      way: { value: WAY },
      wayTop: { value: WAY_TOP },
      wayWidth: { value: WAY_WIDTH },
    };
  }

  setLens() {}

  /** Before the clouds are drawn, in every frame in which they are in view. `drift` says how far they have moved. */
  draw() {}
}
