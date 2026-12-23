// The colors of the galaxy and its stars.
import { lamp } from './colors.js';

export const galaxy = {
  oldStars: lamp('#FFCE93', 1),
  youngStars: lamp('#A9C1F5', 0.55),
  discGlow: lamp('#C3B4C0', 0.35),
  redGas: lamp('#FF7F92', 0.55),
  core: lamp('#FFE2B4', 1),
  coreEdge: lamp('#F2A765', 1),
  nebulaWarm: lamp('#8A5A48', 1),
  nebulaCool: lamp('#3A5488', 1),
};

// From warm to cool, as parts from 0 to 1.
export const starColors = ['#FFC58E', '#FFE3C2', '#FFF6EA', '#E6EDFF', '#B9CDFF'].map((hex) => (
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
));
