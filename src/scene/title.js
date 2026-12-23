// Hangs the sign in the night sky, in the middle of the first view: the site's name
// in softly glowing letters, and the short line that glows in the glass under it.
import { Vector2, Vector3 } from 'three';
import settings from '../../settings.js';
import { cameraAt } from './camera.js';
import { lamp } from './colors.js';
import { drawLetters } from './letters.js';
import { LENS } from './placing.js';

const AWAY = 9;               // how far in front of the camera it hangs
const FONTS_WAIT = 4000;      // milliseconds
// The room for the name, as a share of the screen, and where its feet are, from the top.
const WIDE = { width: 0.56, height: 0.145, foot: 0.405 };
const TALL = { width: 0.72, height: 0.22, foot: 0.335 };
const GLOW = lamp('#F0F8FF', 1.45 * settings.night.letterGlow);   // a cold white, dim enough to keep some tone on the screen

export class Title {
  constructor({ text, font }) {
    this.name = { text, font };
    this.line = document.querySelector('.tagline');
    this.uniforms = {
      letters: { value: null },
      titleAt: { value: new Vector3() },
      titleSize: { value: new Vector2() },
      titleLetter: { value: 1 },
      titleShown: { value: 1 },
      titleGlow: { value: GLOW },
      titleLight: { value: null },
      titleLightSize: { value: new Vector2() },
    };
  }

  /** Waits for the fonts of both. If one is missing or takes too long, the next one on its list is drawn. */
  prepare() {
    const fonts = [this.name, this.styleOfLine()].map(({ text, font }) => document.fonts.load(font.replace('SIZE', '100px'), text));
    return Promise.race([Promise.allSettled(fonts), new Promise((goOn) => { setTimeout(goOn, FONTS_WAIT); })]);
  }

  styleOfLine() {
    const { fontFamily, fontWeight, fontSize } = getComputedStyle(this.line);
    return { text: this.line.textContent, font: `${fontWeight} SIZE ${fontFamily}`, size: parseFloat(fontSize) };
  }

  setSize(width, height, ratio) {
    const room = height > width ? TALL : WIDE;
    const line = this.styleOfLine();
    line.size *= ratio;
    const letters = drawLetters({
      ...this.name, line, box: { width: room.width * width * ratio, height: room.height * height * ratio },
    });
    const { letters: picture, titleAt, titleSize, titleLetter, titleLight, titleLightSize } = this.uniforms;
    picture.value?.dispose();
    picture.value = letters.texture;
    titleLight.value?.dispose();
    titleLight.value = letters.light.texture;
    titleLightSize.value.set(letters.light.width, letters.light.height);

    // From sizes on the screen to sizes in the world, where the sign hangs.
    const { eye, raised } = cameraAt(0);
    const letter = (letters.letter / (height * ratio)) * LENS * 2 * AWAY;
    const foot = eye.y + ((1 - room.foot * 2) * LENS + raised) * AWAY;
    titleLetter.value = letter;
    titleSize.value.set(letters.width, letters.height);
    this.height = foot + letters.foot * letter;   // where it hangs on the first screen. From there it can glide up
    titleAt.value.set(eye.x, this.height, eye.z - AWAY);
  }
}
