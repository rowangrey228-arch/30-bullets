// What the shape of the clouds needs to know: the noise it is made of, the way
// down for the camera, and where the tall clouds stand.
import { Vector4 } from 'three';
import { WAY_DOWN } from './camera.js';

export class CloudShape {
  constructor({ shapes }) {
    this.uniforms = {
      shapes: { value: shapes },
      path: { value: WAY_DOWN },
      towers: { value: [new Vector4(), new Vector4(), new Vector4()] },
    };
  }

  /** Tall clouds left and right frame the title. On a narrow screen only their inner sides show. */
  setLens({ x: wide }) {
    const aside = Math.max(0, 1.4 - wide * 2);
    const [left, right, middle] = this.uniforms.towers.value;
    left.set(-0.80 * wide * 7.4 - aside, -7.4, 3.9, 3.0);
    right.set(0.92 * wide * 8.2 + aside, -8.2, 3.5, 2.8);
    middle.set(-0.1 * wide * 15, -15, 3.0, 3.6);
  }
}
