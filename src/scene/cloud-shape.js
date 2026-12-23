// What the shape of the clouds needs to know: the patterns it is made of and
// the way down for the camera.
import { WAY_DOWN } from './camera.js';

export class CloudShape {
  constructor({ shapes }) {
    this.uniforms = {
      mass: { value: shapes.mass },
      shapes: { value: shapes.billows },
      fine: { value: shapes.fine },
      path: { value: WAY_DOWN },
    };
  }

  setLens() {}

  /** Before the clouds are drawn, in every frame in which they are in view. `drift` says how far they have moved. */
  draw() {}
}
