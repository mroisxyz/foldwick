// The frame composer: it owns the canvas, the device-pixel-ratio transform and the logical
// 1280x720 coordinate space, then paints the maze viewport, the side panel and any overlay in
// that order. It also registers each frame's clickable regions on ui.hit and turns a pointer
// event into logical coordinates.

import { FIELD, PALETTE } from './config.js';
import { drawHud } from './hud.js';
import { drawMaze } from './mazeView.js';
import { drawScreens } from './screens.js';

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
    drawHud(context, world, ui);
    drawScreens(context, world, screen, ui);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical, resize };
}
