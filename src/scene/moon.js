// Paints our moon, once at the start: no photo, only the map in moon-map.js and the rules by which its ground was
// made. After that the scene only has to show the finished picture. Three steps:
//   1. the chart: where the dark plains lie
//   2. the ground: every crater and every patch of bright dust adds its slope, its height and its brightness
//   3. the light: the sun shines on this ground from the side
import {
  BufferAttribute, CustomBlending, DataTexture, GLSL3, HalfFloatType, InstancedBufferGeometry, InstancedInterleavedBuffer,
  InterleavedBufferAttribute, LinearFilter, LinearMipmapLinearFilter, Mesh, OneFactor, OrthographicCamera, RawShaderMaterial,
  Vector3, WebGLRenderTarget,
} from 'three';
import { CHART, CRATER_REACH, DAB_REACH, DARKEST, FILL, craterMarks, drawChart, dustMarks } from './moon-marks.js';
import { ScreenPass } from './screen-pass.js';
import craterShader from './shaders/moon-crater.glsl?raw';
import dustShader from './shaders/moon-dust.glsl?raw';
import lightShader from './shaders/moon-light.glsl?raw';
import markShader from './shaders/moon-mark.glsl?raw';

const SIZE = 1024;             // pixels. On the screen it is about half as large, on a sharp display

// Three days before full moon: seen from there, the sun stands this many degrees to the right of us, and a little higher.
const SUN = { right: 40, up: 2 };

const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Paints it and returns what moon.glsl needs, by name. */
export async function paintMoon(renderer) {
  const chart = drawChart();
  await breath();
  const fill = { value: FILL };
  const ground = new WebGLRenderTarget(SIZE, SIZE, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
  const picture = new WebGLRenderTarget(SIZE, SIZE, { minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true, depthBuffer: false });

  const craters = marks(craterMarks(chart), craterShader, CRATER_REACH, fill);
  await breath();
  const dust = marks(dustMarks(chart), dustShader, DAB_REACH, fill);
  const [right, up] = [SUN.right, SUN.up].map((degrees) => (degrees * Math.PI) / 180);
  const light = new ScreenPass({
    shader: lightShader,
    defines: { DARKEST: DARKEST.toFixed(2) },
    uniforms: {
      fill,
      chart: { value: chartPicture(chart) },
      ground: { value: ground.texture },
      sunAt: { value: new Vector3(Math.sin(right) * Math.cos(up), Math.sin(up), Math.cos(right) * Math.cos(up)) },
    },
  });
  await Promise.all([light.prepare(renderer), ...[craters, dust].map((layer) => renderer.compileAsync(layer, camera))]);

  // Everything adds up, so it has to start from nothing. That is also true for the fourth number, the brightness.
  const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(ground);
  renderer.setClearAlpha(0);
  renderer.clear();
  renderer.setClearAlpha(alpha);
  renderer.render(craters, camera);
  renderer.render(dust, camera);
  light.draw(renderer, picture);

  for (const layer of [craters, dust]) {
    layer.geometry.dispose();
    layer.material.dispose();
  }
  light.uniforms.chart.value.dispose();
  light.dispose();
  ground.dispose();
  return { moonPicture: { value: picture.texture } };
}

/** Lets the page answer to clicks and keys between two steps. */
function breath() {
  return new Promise((done) => { setTimeout(done); });
}

/** Eight numbers for each mark, of which the shader calls the first four `place` and the others `looks`. */
function marks(numbers, fragmentShader, reach, fill) {
  const each = new InstancedInterleavedBuffer(numbers, 8);
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute('place', new InterleavedBufferAttribute(each, 4, 0));
  geometry.setAttribute('looks', new InterleavedBufferAttribute(each, 4, 4));
  geometry.instanceCount = numbers.length / 8;
  const layer = new Mesh(geometry, new RawShaderMaterial({
    glslVersion: GLSL3, vertexShader: markShader, fragmentShader, uniforms: { fill }, defines: { REACH: reach.toFixed(2) },
    // All of them add up.
    depthTest: false, depthWrite: false, transparent: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneFactor,
  }));
  layer.frustumCulled = false;
  return layer;
}

function chartPicture(chart) {
  const texture = new DataTexture(chart, CHART, CHART);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
