// The galaxy painted with a simple brush, for devices without 3D: many soft
// spots of light, dust on top of them, and thousands of small stars.
import settings from '../../settings.js';
import { LENS, placeGalaxy, repeatable, spotInGalaxy, WINDING } from './placing.js';

const WARM = [255, 206, 147];
const COOL = [150, 178, 240];
const ROSE = [255, 130, 150];
const DUST = [22, 10, 8];

export function paintGalaxy(canvas) {
  const ratio = Math.min(window.devicePixelRatio, 2);
  const width = Math.round(canvas.clientWidth * ratio);
  const height = Math.round(canvas.clientHeight * ratio);
  canvas.width = width;
  canvas.height = height;
  const pen = canvas.getContext('2d');
  const random = repeatable(7);
  const half = height / 2;

  pen.fillStyle = settings.colors.background;
  pen.fillRect(0, 0, width, height);

  const { at, side, up, size } = placeGalaxy(LENS * (width / height), LENS);
  const scale = half / LENS;
  const middle = [width / 2 + at[0] * scale, half - at[1] * scale];
  const add = (color, x, y, reach, strength) => {
    pen.globalAlpha = Math.min(strength, 1);
    pen.drawImage(spotOf(color), x - reach, y - reach, reach * 2, reach * 2);
  };

  // Faint clouds of gas across the whole sky.
  pen.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i += 1) {
    add([[46, 58, 120], [92, 50, 78], [40, 70, 110]][i % 3], random() * width, random() * height, height * (0.25 + random() * 0.4), 0.05 + random() * 0.05);
  }

  // From here on, the pen lies flat on the tilted disc.
  const flat = () => pen.setTransform(
    side[0] * size * scale, -side[1] * size * scale, up[0] * size * scale, -up[1] * size * scale, ...middle,
  );
  const onScreen = (x, y) => [
    middle[0] + (side[0] * x + up[0] * y) * size * scale,
    middle[1] - (side[1] * x + up[1] * y) * size * scale,
  ];
  flat();
  add(WARM, 0, 0, 1.15, 0.10);
  add(WARM, 0, 0, 0.62, 0.22);
  for (let i = 0; i < 2600; i += 1) {
    const { out, angle } = spotInGalaxy(random, 0.34);
    const x = Math.cos(angle) * out;
    const y = Math.sin(angle) * out;
    const cool = Math.min(Math.max((out - 0.12) / 0.3, 0), 1);
    const color = i % 23 === 0 && out > 0.2 ? ROSE : random() < cool ? COOL : WARM;
    // The crowded middle needs less from each spot, or it would burn out to white.
    const calm = Math.min(0.16 + out * 2.2, 1);
    add(color, x, y, (0.02 + random() * 0.07) * (0.6 + out), (0.10 + random() * 0.16) * Math.exp(-out * 1.1) * calm);
  }
  pen.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 1500; i += 1) {
    // Dust gathers along the inner edge of the arms.
    const out = 0.09 + random() * 0.62;
    const angle = WINDING * Math.log(out + 0.03) + (i % 2) * Math.PI - 0.42 + (random() + random() - 1) * 0.5;
    add(DUST, Math.cos(angle) * out, Math.sin(angle) * out, 0.012 + random() * 0.045 * (0.5 + out), 0.05 + random() * 0.20);
  }
  pen.globalCompositeOperation = 'lighter';
  add([242, 167, 101], 0, 0, 0.42, 0.34);
  add(WARM, 0, 0, 0.22, 0.42);
  pen.setTransform(1, 0, 0, 1, 0, 0);
  add([255, 222, 172], ...middle, size * scale * 0.12, 0.6);
  add([255, 240, 214], ...middle, size * scale * 0.05, 0.75);

  // Stars in the galaxy, then stars everywhere, right into the corners.
  const room = Math.min((canvas.clientWidth * canvas.clientHeight) / 1.3e6, 1.6);
  for (let i = 0; i < 14000 * room; i += 1) {
    const { out, angle } = spotInGalaxy(random);
    const [x, y] = onScreen(Math.cos(angle) * out, Math.sin(angle) * out);
    dot(out < 0.2 || random() < 0.4 ? [255, 226, 190] : [206, 220, 255], x, y, 0.4 + random() * 0.45, (0.2 + random() * 0.6) * Math.min(0.25 + out * 3, 1));
  }
  for (let i = 0; i < 3400 * room; i += 1) {
    const bright = random() ** 14;
    const color = [[255, 214, 170], [255, 246, 234], [226, 234, 255], [190, 208, 255]][Math.floor(random() * 4)];
    const x = random() * width;
    const y = random() * height;
    dot(color, x, y, 0.4 + bright * 1.5, 0.18 + random() * 0.45 + bright);
    if (bright > 0.55) add(color, x, y, half * 0.02 * bright, 0.35);
  }

  function dot(color, x, y, reach, strength) {
    pen.globalAlpha = Math.min(strength, 1);
    pen.fillStyle = `rgb(${color})`;
    const r = reach * ratio;
    pen.beginPath();
    pen.arc(x, y, r, 0, Math.PI * 2);
    pen.fill();
  }
}

/** A soft round spot of one color. Each color is drawn once and then used again and again. */
const spots = new Map();
function spotOf(color) {
  const name = color.join();
  if (!spots.has(name)) {
    const spot = document.createElement('canvas');
    spot.width = 64;
    spot.height = 64;
    const pen = spot.getContext('2d');
    const fade = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (let i = 0; i <= 8; i += 1) fade.addColorStop(i / 8, `rgba(${name},${(Math.exp(-((i / 8) ** 2) * 4) - Math.exp(-4)) / (1 - Math.exp(-4))})`);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 64, 64);
    spots.set(name, spot);
  }
  return spots.get(name);
}
