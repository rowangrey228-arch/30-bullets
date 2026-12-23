// The whole background: sky, clouds, galaxy and stars. The page calls `draw`
// for every frame with how deep the camera is.
import { MathUtils, Matrix3, Matrix4, Vector2, Vector3, WebGLRenderer } from 'three';
import settings from '../../settings.js';
import { Clouds } from './clouds.js';
import { galaxy as galaxyColors, lightFor, sunGlow } from './colors.js';
import { paintGalaxy, placeGalaxy, turnGalaxy } from './galaxy.js';
import { journeyAt } from './journey.js';
import { makeNoise } from './noise.js';
import { ScreenPass } from './screen-pass.js';
import { makeSky } from './sky.js';
import { Stars } from './stars.js';
import backdropShader from './shaders/backdrop.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';
import spaceShader from './shaders/space.glsl?raw';

const LENS = 0.645;           // how wide the camera sees, up and down
const GALAXY_AWAY = 10;
const CLOUDS_END = 0.70;      // deeper than this no cloud is left in view

export async function startScene(canvas, level) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;

  const { shapes, map } = await makeNoise(renderer, level.noise);
  const disc = await paintGalaxy(renderer, level.galaxy);

  const { colors: start } = journeyAt(0);
  const value = (of) => ({ value: of });
  const shared = {
    lens: value(new Vector2(1, LENS)),
    look: value(new Matrix3()),
    lookSpace: value(new Matrix3()),
    eye: value(new Vector3()),
    drift: value(new Vector2()),
    time: value(0),
    sky: value(makeSky()),
    map: value(map),
    sun: value(new Vector3()),
    lamp: value(new Vector3()),
    sunGlow: value(lightFor(sunGlow)),
    ...Object.fromEntries(Object.entries(start).filter(([name]) => name !== 'at').map(([name, of]) => [name, value(of)])),
    disc: value(disc),
    galaxyAt: value(new Vector3()),
    galaxyTurn: value(new Matrix3()),
    galaxySize: value(1),
    core: value(galaxyColors.core),
    coreEdge: value(galaxyColors.coreEdge),
    nebulaWarm: value(galaxyColors.nebulaWarm),
    nebulaCool: value(galaxyColors.nebulaCool),
    emptySpace: value(lightFor(settings.colors.background)),
    clouds: value(null),
    cloudPixels: value(new Vector2(1, 1)),
  };

  const clouds = new Clouds(shared, shapes, level);
  const stars = new Stars(shared, Math.min(settings.motion.stars, level.stars));
  const backdrop = (defines) => new ScreenPass({
    shader: backdropShader.replace('#include sky', skyShader).replace('#include space', spaceShader), uniforms: shared, defines,
  });
  const withSky = backdrop({ SKY: 1 });
  const onlySpace = backdrop({});
  await Promise.all([clouds, stars, withSky, onlySpace].map((part) => part.prepare(renderer)));

  let place;
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, level.pixelRatio));
    renderer.setSize(width, height, false);
    shared.lens.value.set(LENS * (width / height), LENS);
    place = placeGalaxy(shared.lens.value, GALAXY_AWAY);
    shared.galaxySize.value = place.size * GALAXY_AWAY;
    // The sun stands to the right, and closer to the middle on a narrow screen.
    const side = Math.atan(shared.lens.value.x * 0.36);
    aim(shared.sun.value, side, 0.052);
    aim(shared.lamp.value, side, 0.16);
    clouds.setSize(width, height);
    stars.uniforms.pixel.value = (height / 2) * renderer.getPixelRatio();
  }
  resize();

  let cloudsShown = false;
  const last = journeyAt(1);
  const lookLast = lookAlong(last.pitch);

  return {
    renderer, stars, clouds, shared, resize,

    draw({ depth, travel, time, seconds, cursor, push }) {
      const { eye, pitch, colors } = journeyAt(Math.min(depth, 1));
      shared.eye.value.copy(eye);
      for (const name of Object.keys(colors)) {
        if (name === 'at') continue;
        if (colors[name].isVector3) shared[name].value.copy(colors[name]);
        else shared[name].value = colors[name];
      }
      const look = lookAlong(pitch);
      shared.look.value.setFromMatrix4(look);
      shared.lookSpace.value.setFromMatrix4(lookLast.clone().transpose().multiply(look));
      shared.time.value = time;
      shared.drift.value.set(-time * 0.016, time * 0.007).multiplyScalar(settings.motion.cloudSpeed);
      shared.galaxyAt.value.copy(place.at).multiplyScalar(1 + 0.9 * (1 - MathUtils.smootherstep(depth, 0.35, 1)));
      if (depth > 1) shared.galaxyAt.value.z -= (depth - 1) * 3.2;
      turnGalaxy(place.facing, time * 0.012, shared.galaxyTurn.value);

      const cloudy = depth < CLOUDS_END;
      if (cloudy) {
        if (!cloudsShown) clouds.restart();
        clouds.draw(renderer);
        shared.clouds.value = clouds.picture.texture;
        shared.cloudPixels.value.set(clouds.picture.width, clouds.picture.height);
      }
      cloudsShown = cloudy;
      (cloudy ? withSky : onlySpace).draw(renderer);

      if (shared.open.value > 0) {
        stars.uniforms.travel.value = travel;
        stars.uniforms.spin.value = time * 0.004;
        stars.step(renderer, { cursor, push: push * settings.motion.starPush, seconds });
        stars.draw(renderer);
      }
    },
  };
}

/** Right, up and forward for a camera tipped by `pitch`. */
function lookAlong(pitch) {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return new Matrix4().set(1, 0, 0, 0, 0, c, s, 0, 0, s, -c, 0, 0, 0, 0, 1);
}

function aim(direction, side, up) {
  direction.set(Math.sin(side) * Math.cos(up), Math.sin(up), -Math.cos(side) * Math.cos(up));
}
