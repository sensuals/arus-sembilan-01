// Keyboard and mouse: WASD/arrows to fly, Space to scan or gather, E to
// descend and ascend, F for the refit bay, B for cruise/burn, the chart is
// clickable, and holding the mouse burns toward the cursor.
import { VIEW } from './config.js';

export const ACTION_SCAN = 1;
export const ACTION_CONFIRM = 2;
export const ACTION_PAUSE = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;
export const ACTION_TARGET_NEXT = 32;
export const ACTION_DESCEND = 64;
export const ACTION_SHOP = 128;
export const ACTION_ROUTE = 256;
export const ACTION_SELL = 512;

/** Wire input on the canvas. Coordinates come back in logical 1280x480 units. */
export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let buyIndex = -1;
  let mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
      y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (event.code === 'Space') actions |= ACTION_SCAN | ACTION_CONFIRM;
    if (event.code === 'Enter') actions |= ACTION_CONFIRM;
    if (event.code === 'KeyP') actions |= ACTION_PAUSE;
    if (event.code === 'KeyR') actions |= ACTION_RESTART;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (event.code === 'KeyE') actions |= ACTION_DESCEND;
    if (event.code === 'KeyF') actions |= ACTION_SHOP;
    if (event.code === 'KeyB') actions |= ACTION_ROUTE;
    if (event.code === 'KeyV') actions |= ACTION_SELL;
    if (event.code === 'Tab') { event.preventDefault(); actions |= ACTION_TARGET_NEXT; }
    if (event.code === 'Digit1') { warp = 1; buyIndex = 0; }
    if (event.code === 'Digit2') { warp = 2; buyIndex = 1; }
    if (event.code === 'Digit3') { warp = 4; buyIndex = 2; }
    if (event.code === 'Digit4') buyIndex = 3;
    if (event.code === 'Digit5') buyIndex = 4;
    if (event.code === 'Digit6') buyIndex = 5;
  });
  window.addEventListener('keyup', (event) => keys.delete(event.code));
  canvas.addEventListener('mousemove', (event) => { const p = toLogical(event); mouse.x = p.x; mouse.y = p.y; });
  canvas.addEventListener('mousedown', (event) => {
    const p = toLogical(event);
    mouse.down = true;
    mouse.clicked = true;
    mouse.clickX = p.x;
    mouse.clickY = p.y;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });

  let warp = 1;

  return {
    /** Flight input for the ship step. aim is in world units when aiming. */
    flight(cam) {
      const turn = (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0);
      const aiming = mouse.down && mouse.x < VIEW.flightW;
      return {
        turn,
        thrust: keys.has('KeyW') || keys.has('ArrowUp') || aiming,
        boost: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        brake: keys.has('KeyS') || keys.has('ArrowDown'),
        aiming,
        aimX: cam.x + mouse.x / (cam.zoom ?? 1),
        aimY: cam.y + mouse.y / (cam.zoom ?? 1),
      };
    },
    /** Surface input: drive with A/D, gather by holding Space. */
    surface() {
      return {
        left: keys.has('KeyA') || keys.has('ArrowLeft'),
        right: keys.has('KeyD') || keys.has('ArrowRight'),
        gather: keys.has('Space'),
      };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeBuy() {
      const taken = buyIndex;
      buyIndex = -1;
      return taken;
    },
    takeClick() {
      if (!mouse.clicked) return null;
      mouse.clicked = false;
      return { x: mouse.clickX, y: mouse.clickY };
    },
    get warp() { return warp; },
    resetWarp() { warp = 1; },
  };
}
