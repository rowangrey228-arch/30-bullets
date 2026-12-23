// Where the clouds are: the patterns they are made of (see noise.js), and when they dissolve.
import { Vector2 } from 'three';
import { cameraAt } from './camera.js';

const THIN = 0.58;   // from this depth on the clouds dissolve,
const LAST = 0.69;   // and here nothing is left of them
const HIDDEN = 0.45; // here the camera is deep in the mist, and nothing firm can be seen any more

export class CloudShape {
  constructor({ shapes }) {
    // Whatever cloud-shape.glsl needs, by name.
    this.uniforms = {
      map: { value: shapes.map },
      shapes: { value: shapes.billows },
      fine: { value: shapes.fine },
      way: { value: new Vector2(cameraAt(HIDDEN).eye.x, cameraAt(HIDDEN).eye.z) },
      goneFrom: { value: new Vector2(...[THIN, LAST].map((at) => cameraAt(at).eye.y)) },
    };
  }
}
