// The galaxy as a still picture behind a normal page: drawn once by the 3D
// scene where that works, and painted with a simple brush where it doesn't.
import { levels } from './quality.js';

export async function showStill(in3d) {
  let draw = null;
  if (in3d) {
    try {
      draw = await in3D(document.getElementById('scene'));
      draw();
    } catch (error) {
      console.warn('The 3D galaxy could not be drawn.', error);
      draw = null;
    }
  }
  if (!draw) {
    // A canvas that was used for 3D can't be painted on, so this takes a new one.
    const old = document.getElementById('scene');
    const canvas = old.cloneNode();
    old.replaceWith(canvas);
    try {
      const { paintGalaxy } = await import('./scene/painted-galaxy.js');
      draw = () => paintGalaxy(canvas);
      draw();
    } catch (error) {
      // Even without any picture the page works, on its plain dark background.
      console.warn('The galaxy could not be painted.', error);
      return;
    }
  }
  document.getElementById('scene').classList.add('ready');
  let waiting;
  window.addEventListener('resize', () => {
    clearTimeout(waiting);
    waiting = setTimeout(draw, 200);
  });
}

async function in3D(canvas) {
  const { startScene } = await import('./scene/index.js');
  const scene = await startScene(canvas, { level: levels[2] });
  return () => {
    scene.resize();
    scene.draw({ depth: 1, travel: 0, time: 0, seconds: 0, cursor: { x: 9, y: 9 }, push: 0 });
  };
}
