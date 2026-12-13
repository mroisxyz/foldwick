// The maze viewport facade: it owns the camera (with breach shake), the sheet clip and the
// painter's order, and hands each layer to mazeScene (desk, parchment, walls, light) or
// mazeDressing (entities, effects, wisp, banner).

import { VIEW } from './config.js';
import { drawDressing, drawOverlay } from './mazeDressing.js';
import { drawDust, drawLight, drawTerrain, sheetInner, updateCamera } from './mazeScene.js';

export function drawMaze(context, world, ui) {
  const state = world.state;
  const time = ui.time ?? 0;
  const camera = updateCamera(state, ui);
  const shakeX = state.shake > 0 ? Math.sin(time * 91) * state.shake * 12 : 0;
  const shakeY = state.shake > 0 ? Math.cos(time * 77) * state.shake * 9 : 0;
  const view = { x: camera.x + shakeX, y: camera.y + shakeY };

  context.save();
  context.beginPath();
  context.rect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  context.clip();

  drawTerrain(context, world, view);

  const inner = sheetInner();
  context.save();
  context.beginPath();
  context.rect(inner.x, inner.y, inner.w, inner.h);
  context.clip();
  drawDressing(context, world, view, time);
  context.restore();

  drawLight(context, state, view, time);
  drawDust(context, state, view, time);
  drawOverlay(context, world);
  context.restore();
}
