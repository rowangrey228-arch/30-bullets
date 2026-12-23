// Stands the site's name in the sky, where it fills its part of the first view.
import { Vector2, Vector3 } from 'three';
import { cameraAt } from './camera.js';
import { title as colors } from './colors.js';
import { drawLetters } from './letters.js';
import { LENS } from './placing.js';

const AWAY = 9;               // how far in front of the camera it stands
const FOOT = 0.455;           // where its feet are on the screen, from the top
const WIDE = { width: 0.80, height: 0.245 };
const TALL = { width: 0.88, height: 0.31 };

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
      ...Object.fromEntries(Object.entries(colors).map(([name, value]) => [name, { value }])),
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

    // From sizes on the screen to sizes in the world, where the title stands.
    const { eye, raised } = cameraAt(0);
    const letter = (letters.letter / (height * ratio)) * LENS * 2 * AWAY;
    const ground = eye.y + ((1 - FOOT * 2) * LENS + raised) * AWAY;
    titleLetter.value = letter;
    titleSize.value.set(letters.width, letters.height);
    titleAt.value.set(eye.x, ground + (letters.tall / 2) * letter, eye.z - AWAY);
    this.top = FOOT - (letters.letter * letters.tall) / (height * ratio);
  }
}
