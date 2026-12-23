// Where the clouds are: the patterns they are made of (see noise.js), and where
// they make room: on the camera's way down, and once more for a look at the moon.
import { Matrix4, Vector2, Vector3, Vector4 } from 'three';
import { cameraAt } from './camera.js';
import { placeMoon } from './moon-place.js';

const THIN = 0.58;         // from this depth on the clouds dissolve,
const LAST = 0.69;         // and here nothing is left of them
const LOOK_BACK = 0.54;    // here, just below the clouds, the moon shows once more through a gap

export class CloudShape {
  constructor({ shapes }) {
    const way = wayDown();
    // Whatever cloud-shape.glsl needs, by name.
    this.uniforms = {
      mass: { value: shapes.mass },
      shapes: { value: shapes.billows },
      fine: { value: shapes.fine },
      wayX: { value: way.x },
      wayZ: { value: way.z },
      wayEnds: { value: way.ends },
      goneFrom: { value: new Vector2(...[THIN, LAST].map((at) => cameraAt(at).eye.y)) },
      gapAt: { value: cameraAt(LOOK_BACK).eye },
      gapTo: { value: new Vector3() },
    };
  }

  /** On a narrow screen the moon hangs in another direction. */
  setLens(lens) {
    this.uniforms.gapTo.value.copy(placeMoon(lens).direction).normalize();
  }

  draw() {}
}

/**
 * Where the camera is at each height y: x = a + b y + c y² + d y³, and the same for z.
 * These curves meet its way in four places, from the first screen to the last clouds.
 */
export function wayDown() {
  const [top, low] = [0, LAST].map((at) => cameraAt(at).eye.y);
  const places = [0, 1, 2, 3].map((i) => {
    const height = top + ((low - top) * i) / 3;
    let [above, below] = [0, LAST];
    for (let n = 0; n < 24; n += 1) {
      const middle = (above + below) / 2;
      if (cameraAt(middle).eye.y > height) above = middle; else below = middle;
    }
    return cameraAt(above).eye;
  });
  const powers = new Matrix4().set(...places.flatMap(({ y }) => [1, y, y ** 2, y ** 3])).invert();
  const curve = (axis) => new Vector4(...places.map((place) => place[axis])).applyMatrix4(powers);
  return { x: curve('x'), z: curve('z'), ends: new Vector2(low, top) };
}
