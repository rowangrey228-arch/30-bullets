// Hangs the sign in the sky, in the middle of the first view: the site's name in
// solid letters, and the short line that is printed on the glass under it.
import { Vector2, Vector3 } from 'three';
import { cameraAt } from './camera.js';
import { drawLetters } from './letters.js';
import { LENS } from './placing.js';

const AWAY = 9;               // how far in front of the camera it hangs
// The room for the name, as a share of the screen, and where its feet are, from the top.
const WIDE = { width: 0.56, height: 0.145, foot: 0.405 };
const TALL = { width: 0.72, height: 0.22, foot: 0.44 };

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
    };
  }

  /** The font of the short line has to be there before it can be drawn. */
  prepare() {
    const { text, font } = this.styleOfLine();
    return document.fonts.load(font.replace('SIZE', '100px'), text);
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
    const { letters: picture, titleAt, titleSize, titleLetter } = this.uniforms;
    picture.value?.dispose();
    picture.value = letters.texture;

    // From sizes on the screen to sizes in the world, where the sign hangs.
    const { eye, raised } = cameraAt(0);
    const letter = (letters.letter / (height * ratio)) * LENS * 2 * AWAY;
    const foot = eye.y + ((1 - room.foot * 2) * LENS + raised) * AWAY;
    titleLetter.value = letter;
    titleSize.value.set(letters.width, letters.height);
    titleAt.value.set(eye.x, foot + letters.foot * letter, eye.z - AWAY);
  }
}
