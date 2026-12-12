// Keyboard and mouse, read once a frame. Keyboard: the fox follows the newest direction key
// still held, so pressing right while up is held turns at once. Mouse: clicks are collected
// with their canvas position for the menus and the HUD buttons.

const DIRECTION_KEYS = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  w: 'up', s: 'down', a: 'left', d: 'right',
  W: 'up', S: 'down', A: 'left', D: 'right',
};

const ACTION_KEYS = {
  Enter: 'confirm',
  ' ': 'confirm',
  h: 'hint',
  H: 'hint',
  m: 'map',
  M: 'map',
  Escape: 'pause',
  r: 'restart',
  R: 'restart',
};

/**
 * An input reader on a canvas: held directions (newest first), actions pressed since the last
 * frame, clicks with their position, and the mouse's latest position.
 */
export function createInput(canvas) {
  const heldDirs = [];
  const pressed = new Set();
  const clicks = [];
  const mouse = { x: 0, y: 0, inside: false };

  function position(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  window.addEventListener('keydown', (event) => {
    const dir = DIRECTION_KEYS[event.key];
    if (dir) {
      if (!heldDirs.includes(dir)) heldDirs.unshift(dir);
      event.preventDefault();
      return;
    }
    const action = ACTION_KEYS[event.key];
    if (action) {
      if (!event.repeat) pressed.add(action);
      if (event.key !== 'r' && event.key !== 'R') event.preventDefault();
    }
  });

  window.addEventListener('keyup', (event) => {
    const dir = DIRECTION_KEYS[event.key];
    if (!dir) return;
    const at = heldDirs.indexOf(dir);
    if (at !== -1) heldDirs.splice(at, 1);
    event.preventDefault();
  });

  canvas.addEventListener('mousemove', (event) => {
    Object.assign(mouse, position(event), { inside: true });
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });
  canvas.addEventListener('click', (event) => {
    clicks.push(position(event));
  });

  return {
    mouse,
    /** The direction key newest held, or null. */
    direction() {
      return heldDirs[0] ?? null;
    },
    /** Whether an action fired since the last frame. */
    pressed(action) {
      return pressed.has(action);
    },
    /** Every click since the last frame, as {x, y}, drained. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** Forget what the frame consumed: call once per frame, after reading. */
    endFrame() {
      pressed.clear();
    },
  };
}
