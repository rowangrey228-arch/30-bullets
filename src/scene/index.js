// The whole background: sky, clouds, galaxy and stars. The page calls `draw`
// for every frame with how deep the camera is.
import { MathUtils, Matrix3, Matrix4, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import settings from '../../settings.js';
import { Clouds } from './clouds.js';
import { galaxy as galaxyColors, lightFor, sunGlow, title as titleColors } from './colors.js';
import { paintGalaxy, placeGalaxy, turnGalaxy } from './galaxy.js';
import { journeyAt } from './journey.js';
import { drawLetters } from './letters.js';
import { makeNoise } from './noise.js';
import { ScreenPass } from './screen-pass.js';
import { makeSky } from './sky.js';
import { Stars } from './stars.js';
import backdropShader from './shaders/backdrop.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';
import spaceShader from './shaders/space.glsl?raw';
import titleShader from './shaders/title.glsl?raw';

const LENS = 0.645;           // how wide the camera sees, up and down
const GALAXY_AWAY = 10;
const CLOUDS_END = 0.70;      // deeper than this no cloud is left in view
const TITLE_AWAY = 9;
const TITLE_END = 0.24;       // deeper than this the title is out of view

export async function startScene(canvas, level, titleStyle) {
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
    cloudsInFront: value(null),
    cloudPixels: value(new Vector2(1, 1)),
    towers: value([new Vector4(), new Vector4(), new Vector4()]),
    letters: value(null),
    titleAt: value(new Vector3()),
    titleSize: value(new Vector2()),
    titleLetter: value(1),
    titleShown: value(1),
    ...Object.fromEntries(Object.entries(titleColors).map(([name, of]) => [name, value(of)])),
  };

  const clouds = new Clouds(shared, shapes, level);
  const stars = new Stars(shared, Math.min(settings.motion.stars, level.stars));
  const backdrop = (defines) => new ScreenPass({
    shader: backdropShader.replace('#include sky', skyShader).replace('#include space', spaceShader).replace('#include title', titleShader), uniforms: shared, defines,
  });
  const withSky = backdrop({ SKY: 1 });
  const onlySpace = backdrop({});
  await Promise.all([clouds, stars, withSky, onlySpace].map((part) => part.prepare(renderer)));

  let place;
  let titleTop;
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
    // Tall clouds left and right frame the title.
    const { x: wide } = shared.lens.value;
    shared.towers.value[0].set(-0.80 * wide * 7.4 - Math.max(0, 1.4 - wide * 2), -7.4, 3.9, 3.0);
    shared.towers.value[1].set(0.92 * wide * 8.2 + Math.max(0, 1.4 - wide * 2), -8.2, 3.5, 2.8);
    shared.towers.value[2].set(-0.1 * wide * 15, -15, 3.0, 3.6);
    placeTitle(width, height);
    clouds.setSize(width, height);
    stars.uniforms.pixel.value = (height / 2) * renderer.getPixelRatio();
  }
  /** Stands the title in the sky, where it fills this part of the first view. */
  function placeTitle(width, height) {
    const box = height > width ? { width: 0.88, height: 0.31 } : { width: 0.80, height: 0.245 };
    const foot = 0.455;
    const ratio = renderer.getPixelRatio();
    const letters = drawLetters({
      ...titleStyle, box: { width: box.width * width * ratio, height: box.height * height * ratio },
    });
    shared.letters.value?.dispose();
    shared.letters.value = letters.texture;
    // From sizes on the screen to sizes in the world, where the title stands.
    const { eye, raised } = journeyAt(0);
    const letter = (letters.letter / (height * ratio)) * LENS * 2 * TITLE_AWAY;
    const ground = eye.y + ((1 - foot * 2) * LENS + raised) * TITLE_AWAY;
    shared.titleLetter.value = letter;
    shared.titleSize.value.set(letters.width, letters.height);
    shared.titleAt.value.set(eye.x, ground + (letters.tall / 2) * letter, eye.z - TITLE_AWAY);
    titleTop = foot - (letters.letter * letters.tall) / (height * ratio);
  }
  resize();

  let cloudsShown = false;
  const last = journeyAt(1);
  const lookLast = lookAlong(last.pitch, 0);

  return {
    renderer, stars, clouds, shared, resize,

    /** Where the title begins on the first screen, from 0 (top) to 1 (bottom). */
    get titleTop() { return titleTop; },

    draw({ depth, travel, time, seconds, cursor, push }) {
      const { eye, pitch, raised, colors } = journeyAt(Math.min(depth, 1));
      shared.eye.value.copy(eye);
      for (const name of Object.keys(colors)) {
        if (name === 'at') continue;
        if (colors[name].isVector3) shared[name].value.copy(colors[name]);
        else shared[name].value = colors[name];
      }
      const look = lookAlong(pitch, raised);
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
        [shared.clouds.value, shared.cloudsInFront.value] = clouds.picture.textures;
        shared.titleShown.value = 1 - MathUtils.smoothstep(depth, TITLE_END - 0.06, TITLE_END);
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

/** Right, up and forward for a camera tipped by `pitch`, with its lens `raised`. */
function lookAlong(pitch, raised) {
  const c = Math.cos(pitch);
  const s = Math.sin(pitch);
  return new Matrix4().set(1, 0, 0, 0, 0, c, s + c * raised, 0, 0, s, -c + s * raised, 0, 0, 0, 0, 1);
}

function aim(direction, side, up) {
  direction.set(Math.sin(side) * Math.cos(up), Math.sin(up), -Math.cos(side) * Math.cos(up));
}
