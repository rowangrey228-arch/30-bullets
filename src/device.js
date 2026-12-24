// What this device can do and what this visitor wants.

const wanted = new URLSearchParams(location.search).get('quality');   // for checking: high, medium, low or still

/** The name of the graphics card, or nothing if there is no 3D at all. */
function findCard() {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) return null;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const name = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return String(name);
}

const card = findCard();
// Without a graphics card, the processor would have to draw everything, far too slowly.
const isSlow = /swiftshader|llvmpipe|software|basic render/i.test(card);

export const device = {
  card,
  isPhone: matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600,
  pinned: ['high', 'medium', 'low'].includes(wanted) ? wanted : null,
  can3d: card !== null && (!isSlow || wanted !== null),
  wantsCalm: wanted === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches,
};
