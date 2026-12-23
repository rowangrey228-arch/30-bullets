// Hangs the site's name in the sky, in the middle of the first view.
import { Vector2, Vector3 } from 'three';
import { cameraAt } from './camera.js';
import { drawLetters } from './letters.js';
import { LENS } from './placing.js';

const AWAY = 9;               // how far in front of the camera it hangs
const FOOT = 0.43;            // where its feet are on the screen, from the top
// The room for the letters, as a share of the screen.
const WIDE = { width: 0.60, height: 0.15 };
const TALL = { width: 0.72, height: 0.22 };

export class Title {
  constructor(style) {
    this.style = style;
    this.top = FOOT;          // where its head is on the screen, from the top
    this.uniforms = {
      letters: { value: null },
      titleAt: { value: new Vector3() },
      titleSize: { value: new Vector2() },
      titleLetter: { value: 1 },
      titleShown: { value: 1 },
    };
  }

  setSize(width, height, ratio) {
    const room = height > width ? TALL : WIDE;
    const letters = drawLetters({
      ...this.style, box: { width: room.width * width * ratio, height: room.height * height * ratio },
    });
    const { letters: picture, titleAt, titleSize, titleLetter } = this.uniforms;
    picture.value?.dispose();
    picture.value = letters.texture;

    // From sizes on the screen to sizes in the world, where the title hangs.
    const { eye, raised } = cameraAt(0);
    const letter = (letters.letter / (height * ratio)) * LENS * 2 * AWAY;
    const foot = eye.y + ((1 - FOOT * 2) * LENS + raised) * AWAY;
    titleLetter.value = letter;
    titleSize.value.set(letters.width, letters.height);
    titleAt.value.set(eye.x, foot + (letters.tall / 2) * letter, eye.z - AWAY);
    this.top = FOOT - (letters.letter * letters.tall) / (height * ratio);
  }
}
