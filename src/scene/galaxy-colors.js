// The colors of the galaxy and its stars.
import { lamp } from './colors.js';

export const galaxy = {
  oldStars: lamp('#FFE6B8', 1),
  youngStars: lamp('#CDE4FF', 1),
  discGlow: lamp('#E6DCD0', 1),
  redGas: lamp('#FF7A90', 1),
  core: lamp('#FFEAC4', 1),
  coreEdge: lamp('#F2A765', 1),
  nebulaWarm: lamp('#8A5A48', 1),
  nebulaCool: lamp('#3A5488', 1),
};

// From warm to cool, as parts from 0 to 1. Most stars are nearly white.
export const starColors = ['#FFB98A', '#FFD9B0', '#FFE9CF', '#FFF4E6', '#FFFFFF', '#F1F4FF', '#DCE6FF', '#C4D6FF', '#A9C6FF'].map((hex) => (
  [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2)
));
