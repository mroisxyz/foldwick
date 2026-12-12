// Keyboard and mouse input. Held direction keys feed the wisp; one-shot presses (start, pause,
// flare, breach, mute) are queued as bit flags and taken once by the loop, so a press between two
// frames is neither lost nor counted twice. Pointer clicks are queued with logical canvas
// coordinates for the buttons and the chart.

import { INPUT_BUFFER } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_FLARE = 4;
export const ACTION_BREACH = 8;
export const ACTION_MUTE = 16;
export const ACTION_RESTART = 32;

const DIRECTION_KEYS = {
  ArrowUp: { x: 0, y: -1 },
  KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  KeyD: { x: 1, y: 0 },
};

const ACTION_KEYS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyF: ACTION_FLARE,
  KeyB: ACTION_BREACH,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
};

export function createInput(target, toLogical) {
  const heldDirections = [];
  let actions = 0;
  let buffered = null;
  let bufferedAt = 0;
  const clicks = [];
  const pointer = { x: -1, y: -1 };

  function removeDirection(code) {
    for (let i = heldDirections.length - 1; i >= 0; i -= 1) {
      if (heldDirections[i].code === code) heldDirections.splice(i, 1);
    }
  }

  window.addEventListener('keydown', (event) => {
    const direction = DIRECTION_KEYS[event.code];
    if (direction) {
      if (!heldDirections.some((entry) => entry.code === event.code)) {
        heldDirections.push({ code: event.code, x: direction.x, y: direction.y });
      }
      buffered = { x: direction.x, y: direction.y };
      bufferedAt = performance.now();
      event.preventDefault();
      return;
    }
    const action = ACTION_KEYS[event.code];
    if (action) {
      if (!event.repeat) actions |= action;
      event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    if (DIRECTION_KEYS[event.code]) {
      removeDirection(event.code);
      event.preventDefault();
    }
  });

  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    heldDirections.length = 0;
    buffered = null;
  });

  target.addEventListener('pointermove', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
  });

  target.addEventListener('pointerdown', (event) => {
    const point = toLogical(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
    clicks.push({ x: point.x, y: point.y, button: event.button });
    if (event.button === 2) actions |= ACTION_FLARE;
    event.preventDefault();
  });

  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** The most recently pressed held direction, or the last one for a short buffer after release. */
    direction() {
      if (heldDirections.length > 0) {
        const last = heldDirections[heldDirections.length - 1];
        return { x: last.x, y: last.y };
      }
      if (buffered !== null && performance.now() - bufferedAt < INPUT_BUFFER * 1000) return buffered;
      return null;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    pointer,
  };
}
