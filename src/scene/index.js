// The whole background: sky, clouds, glass, title, galaxy and stars. The page calls
// `draw` for every frame and says how deep the camera is.
import { DataTexture, MathUtils, Matrix3, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import settings from '../../settings.js';
import { cameraAt, lookAlong } from './camera.js';
import { CloudLight } from './cloud-light.js';
import { CloudShape } from './cloud-shape.js';
import { Clouds } from './clouds.js';
import { lightFor } from './colors.js';
import { galaxy as galaxyColors } from './galaxy-colors.js';
import { GalaxyPainter, turnGalaxy } from './galaxy.js';
import { Glass } from './glass.js';
import { placeMoon } from './moon-place.js';
import { paintMoon } from './moon.js';
import { makeNoise } from './noise.js';
import { LENS, placeGalaxy } from './placing.js';
import { ScreenPass } from './screen-pass.js';
import { makeSky } from './sky.js';
import { Stars } from './stars.js';
import { Title } from './title.js';
import backdropShader from './shaders/backdrop.glsl?raw';
import glassShader from './shaders/glass.glsl?raw';
import moonShader from './shaders/moon.glsl?raw';
import nightStarsShader from './shaders/night-stars.glsl?raw';
import skyShader from './shaders/sky.glsl?raw';
import softenShader from './shaders/soften.glsl?raw';
import spaceShader from './shaders/space.glsl?raw';
import titleShader from './shaders/title.glsl?raw';
import toneShader from './shaders/tone.glsl?raw';

const GALAXY_AWAY = 10;
const CLOUDS_END = 0.40;      // deeper than this no clouds are drawn, because the mist around the camera hides them,
const MIST_END = 0.70;        // and deeper than this the mist is gone too
const ABOVE = 1.4;            // so high no cloud reaches, see ROOF in cloud-shape.glsl
const TITLE_END = 0.24;       // deeper than this the sign is out of view
const TITLE_RISES = 1;        // how far it has glided up at depth 0.1. After that it goes faster and faster

const value = (of) => ({ value: of });
const noClouds = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
noClouds.needsUpdate = true;

const backdropWithParts = Object.entries({
  space: spaceShader, tone: toneShader, sky: skyShader, moon: moonShader, 'night-stars': nightStarsShader,
  soften: softenShader, title: titleShader, glass: glassShader,
}).reduce((whole, [name, part]) => whole.replace(`#include ${name}\n`, () => `${part}\n`), backdropShader);

/**
 * `titleStyle` holds the words and the font of the title. Without it there is no
 * sky at all, only the galaxy: enough for the still picture.
 */
export async function startScene(canvas, { level, titleStyle }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  let broken = null;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => { broken = gl.getShaderInfoLog(fragment) || gl.getProgramInfoLog(program); };

  const end = cameraAt(1);
  const backToEnd = lookAlong(end).invert();
  const { colors: start } = cameraAt(titleStyle ? 0 : 1);
  const painter = new GalaxyPainter(2048);
  const shared = {
    lens: value(new Vector2(1, LENS)),
    look: value(new Matrix3()),
    lookSpace: value(new Matrix3()),
    eye: value(new Vector3()),
    time: value(0),
    ...Object.fromEntries(Object.entries(start).map(([name, of]) => [name, value(of)])),
    disc: value(painter.picture.texture),
    galaxyAt: value(new Vector3()),
    galaxyTurn: value(new Matrix3()),
    galaxySize: value(1),
    core: value(galaxyColors.core),
    coreEdge: value(galaxyColors.coreEdge),
    nebulaWarm: value(galaxyColors.nebulaWarm),
    nebulaCool: value(galaxyColors.nebulaCool),
    emptySpace: value(lightFor(settings.colors.background)),
    clouds: value(noClouds),
    cloudsInFront: value(noClouds),
    mist: value(noClouds),
    cloudPixels: value(new Vector2(1, 1)),
  };

  const backdrop = (defines) => new ScreenPass({
    shader: backdropWithParts,
    uniforms: shared,
    defines,
  });

  let clouds = null;
  let title = null;
  let glass = null;
  let withSky = null;
  if (titleStyle) {
    title = new Title(titleStyle);
    const { shapes } = await makeNoise(renderer, 128);
    Object.assign(shared, {
      drift: value(new Vector2()),
      ...await makeSky(renderer),
      sun: value(new Vector3(0, 1, 0)),   // where the light comes from: the moon
      moonPlace: value(new Vector4()),    // the direction to its middle, and its radius at distance 1
      moonAt: value(new Vector2()),       // its middle on the screen, counted like `lens`
      moonRadius: value(1),
      ...await paintMoon(renderer),
      ...title.uniforms,
    });
    glass = new Glass(shared);
    Object.assign(shared, glass.uniforms);
    const shape = new CloudShape({ shapes });
    clouds = new Clouds(shared, shape, new CloudLight(shared, shape));
    withSky = backdrop({ SKY: 1 });
  }
  const onlySpace = backdrop({});
  const stars = new Stars(shared, settings.motion.stars);
  await Promise.all([painter, title, clouds, glass, withSky, onlySpace, stars].map((part) => part?.prepare(renderer)));

  let place;
  let moon;
  let cloudy = false;
  const finest = () => Math.min(window.devicePixelRatio, 2);

  /** As many pixels as the level allows. This is all that a new level changes, so it takes no time in flight. */
  function setPixels() {
    const { clientWidth: width, clientHeight: height } = canvas;
    renderer.setPixelRatio(Math.min(finest(), Math.sqrt(level.pixels / (width * height))));
    renderer.setSize(width, height, false);
    stars.uniforms.pixel.value = (height / 2) * renderer.getPixelRatio();
  }

  /** The page has another size. The letters are painted anew for it, which takes a moment. */
  function resize() {
    const { clientWidth: width, clientHeight: height } = canvas;
    setPixels();
    shared.lens.value.set(LENS * (width / height), LENS);
    place = placeGalaxy(shared.lens.value.x, shared.lens.value.y);
    shared.galaxySize.value = place.size * GALAXY_AWAY;
    if (!titleStyle) return;
    moon = placeMoon(shared.lens.value);
    shared.sun.value.copy(moon.light);
    shared.moonPlace.value.set(...moon.direction, moon.radius);
    shared.moonRadius.value = moon.radius;
    title.setSize(width, height, finest());
    glass.setSize(width, height);
    clouds.setSize(width, height);
  }

  function setLevel(next) {
    const pixels = level.pixels;
    level = next;
    clouds?.setLevel(level);
    stars.uniforms.count.value = Math.round(settings.motion.stars * level.stars);
    if (level.pixels !== pixels) setPixels();
  }
  setLevel(level);
  resize();

  return {
    renderer, stars, clouds, shared, resize, setLevel,

    /** Whether all of the clouds are in view, not hidden by mist. This is what takes the most time to draw. */
    get cloudy() { return cloudy && shared.eye.value.y > ABOVE; },

    draw({ depth, travel, time, seconds, cursor, push }) {
      const camera = cameraAt(Math.min(depth, 1));
      shared.eye.value.copy(camera.eye);
      for (const [name, color] of Object.entries(camera.colors)) {
        if (color.isVector3) shared[name].value.copy(color);
        else shared[name].value = color;
      }
      shared.look.value.copy(lookAlong(camera));
      shared.lookSpace.value.multiplyMatrices(backToEnd, shared.look.value);
      if (moon) {
        const { x, y, z } = moon.direction.clone().applyMatrix3(shared.look.value.clone().invert());
        shared.moonAt.value.set(x, y).divideScalar(z > 0.1 ? z : 0.01);
      }
      shared.time.value = time;
      shared.galaxyAt.value.set(...place.at).multiplyScalar(GALAXY_AWAY * (1 + 0.9 * (1 - MathUtils.smootherstep(depth, 0.35, 1))));
      if (depth > 1) shared.galaxyAt.value.z -= (depth - 1) * 3.2;
      turnGalaxy(place, time * 0.012, shared.galaxyTurn.value);

      const spaceShows = shared.open.value > 0;
      if (spaceShows) painter.finish(renderer);
      else painter.work(renderer);

      const misty = Boolean(clouds) && depth < MIST_END;
      const hidden = !cloudy;
      cloudy = misty && depth < CLOUDS_END;
      if (cloudy && hidden) clouds.restart();
      if (misty) {
        shared.drift.value.set(-time * 0.016, time * 0.007).multiplyScalar(settings.motion.cloudSpeed);
        shared.titleAt.value.y = title.height + TITLE_RISES * (depth / 0.1) ** 2;
        shared.titleShown.value = 1 - MathUtils.smoothstep(depth, TITLE_END - 0.06, TITLE_END);
        clouds.draw(renderer, cloudy);
        if (shared.titleShown.value > 0) glass.draw(renderer);
      }
      [shared.clouds.value, shared.cloudsInFront.value] = cloudy ? clouds.picture.textures : [noClouds, noClouds];
      if (cloudy) shared.cloudPixels.value.set(clouds.picture.width, clouds.picture.height);
      shared.mist.value = misty ? clouds.mist.texture : noClouds;
      // Below the clouds the dark sky stays a little longer, until space has fully opened.
      const skyShows = Boolean(clouds) && shared.open.value < 1;
      (skyShows ? withSky : onlySpace).draw(renderer);

      if (spaceShows) {
        stars.uniforms.travel.value = travel;
        stars.uniforms.spin.value = time * 0.004;
        stars.step(renderer, { cursor, push: push * settings.motion.starPush, seconds });
        stars.draw(renderer);
      }
      if (broken) throw new Error(`This graphics card can't draw the scene: ${broken}`);
    },
  };
}
