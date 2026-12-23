// The galaxy. Its picture is painted once, at the start, and then only turned
// and tilted, so it can be as detailed as we like without slowing anything down.
import { LinearFilter, LinearMipmapLinearFilter, Matrix3, Vector3, WebGLRenderTarget } from 'three';
import { galaxy as colors } from './colors.js';
import { ScreenPass } from './screen-pass.js';
import noise from './shaders/noise.glsl?raw';
import discShader from './shaders/disc.glsl?raw';

const WINDING = 3.4;     // how tightly the arms are wound

export async function paintGalaxy(renderer, size) {
  const picture = new WebGLRenderTarget(size, size, {
    magFilter: LinearFilter, minFilter: LinearMipmapLinearFilter, generateMipmaps: true, depthBuffer: false, anisotropy: 4,
  });
  const paint = new ScreenPass({
    shader: noise + discShader,
    defines: { WINDING: WINDING.toFixed(3) },
    uniforms: Object.fromEntries(['oldStars', 'youngStars', 'discGlow', 'redGas'].map((name) => [name, { value: colors[name] }])),
  });
  await paint.prepare(renderer);
  paint.draw(renderer, picture);
  paint.dispose();
  return picture.texture;
}

/** Where the galaxy hangs on this screen: its middle beside the panel on a wide one, above it on a tall one. */
export function placeGalaxy(lens, away) {
  const wide = lens.x / lens.y > 1;
  const at = new Vector3(lens.x * (wide ? 0.50 : 0.22), lens.y * (wide ? 0.30 : 0.70), 1).multiplyScalar(away);
  const tilt = wide ? 1.08 : 1.0;
  const roll = wide ? 0.42 : 0.5;
  const facing = new Vector3(-Math.sin(roll) * Math.sin(tilt), Math.cos(roll) * Math.sin(tilt), -Math.cos(tilt));
  return { at, facing, size: wide ? 0.98 : 0.86 };
}

/** The two sides of the disc and the way it faces, after turning by `angle`. */
export function turnGalaxy(facing, angle, turn = new Matrix3()) {
  const side = new Vector3(1, 0, 0).cross(facing).normalize();
  const up = new Vector3().crossVectors(facing, side);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const x = side.clone().multiplyScalar(c).addScaledVector(up, s);
  const y = up.multiplyScalar(c).addScaledVector(side, -s);
  return turn.set(x.x, y.x, facing.x, x.y, y.y, facing.y, x.z, y.z, facing.z);
}
