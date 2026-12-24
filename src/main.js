import './style.css';
import { device } from './device.js';
import { startJourney } from './journey.js';
import { showStill } from './still.js';
import { startTool } from './tool.js';

// The tool comes first and never waits for the pictures behind it.
startTool();

const page = document.documentElement;

if (device.can3d && !device.wantsCalm) {
  page.dataset.mode = 'journey';
  startJourney({ onFail: () => stayStill(false) });
} else {
  stayStill(device.can3d);
}

/** Without movement or without 3D: a normal page, the tool ready, and the galaxy as a still picture. */
function stayStill(in3d) {
  page.dataset.mode = 'still';
  showStill(in3d);
}
