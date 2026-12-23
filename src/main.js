import './style.css';
import { startJourney } from './journey.js';
import { startTool } from './tool.js';

// The tool comes first and never waits for the pictures behind it.
startTool();

const page = document.documentElement;

/** Without movement or 3D: a normal page with the tool ready to use. */
function stayStill() {
  page.dataset.mode = 'still';
}

if (canTravel()) {
  page.dataset.mode = 'journey';
  startJourney(stayStill);
} else {
  stayStill();
}

/** Whether this visitor wants movement and this device can draw it on a graphics card. */
function canTravel() {
  const quality = new URLSearchParams(location.search).get('quality');
  if (quality === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return false;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const card = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return Boolean(quality) || !/swiftshader|llvmpipe|software|basic render/i.test(card);
}
