// The frame composer: it owns the canvas, the device-pixel-ratio transform and the logical
// 1280x720 coordinate space, then paints the maze viewport, the side panel and any overlay in
// that order. It also registers each frame's clickable regions on ui.hit and turns a pointer
// event into logical coordinates.

import { FIELD, PALETTE } from './config.js';
import { drawHud } from './hud.js';
import { drawMaze } from './mazeView.js';
import { drawScreens } from './screens.js';

let grainPattern = null;

/** A tileable parchment grain, made once from a small seeded noise field and a few fibres. */
function makeGrain(context) {
  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const grain = canvas.getContext('2d');
  const image = grain.createImageData(size, size);
  let seed = 0x1f2e3d4c;
  for (let i = 0; i < size * size; i += 1) {
    seed ^= seed << 13;
    seed >>>= 0;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    seed >>>= 0;
    const value = 205 + (seed % 50);
    image.data[i * 4] = value;
    image.data[i * 4 + 1] = value - 6;
    image.data[i * 4 + 2] = value - 18;
    image.data[i * 4 + 3] = 255;
  }
  grain.putImageData(image, 0, 0);
  grain.strokeStyle = 'rgba(90, 70, 40, 0.22)';
  grain.lineWidth = 0.6;
  for (let i = 0; i < 34; i += 1) {
    const x = (i * 47) % size;
    const y = (i * 83) % size;
    grain.beginPath();
    grain.moveTo(x, y);
    grain.quadraticCurveTo(x + 8, y + 5, x + 15, y + 2);
    grain.stroke();
  }
  return context.createPattern(canvas, 'repeat');
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const cssWidth = window.innerWidth;
    const cssHeight = window.innerHeight;
    canvas.width = Math.max(1, Math.round(cssWidth * ratio));
    canvas.height = Math.max(1, Math.round(cssHeight * ratio));
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const px = (clientX - rect.left) * (canvas.width / Math.max(1, rect.width));
    const py = (clientY - rect.top) * (canvas.height / Math.max(1, rect.height));
    return { x: (px - view.x) / view.scale, y: (py - view.y) / view.scale };
  }

  function draw(world, screen, ui) {
    ui.hit.length = 0;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.ink;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.void;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawMaze(context, world, ui);
    if (grainPattern === null) grainPattern = makeGrain(context);
    context.save();
    context.globalAlpha = 0.05;
    context.fillStyle = grainPattern;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.restore();
    drawHud(context, world, ui);
    drawScreens(context, world, screen, ui);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, resize };
}
