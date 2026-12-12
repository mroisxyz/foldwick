// The chart in the side panel: every cell the wisp has seen, drawn small. The exit is always
// marked so there is a way out to aim for; relics and tool pickups appear once their cell is
// explored; the wisp is the warm dot and a pinned waypoint is a small flag.

import { PALETTE } from './config.js';
import { E, hasWall, N, S, W } from './maze.js';

export function minimapCellAt(rect, maze, x, y) {
  const pad = 10;
  const size = Math.min((rect.w - pad * 2) / maze.cols, (rect.h - pad * 2) / maze.rows);
  const ox = rect.x + (rect.w - size * maze.cols) / 2;
  const oy = rect.y + (rect.h - size * maze.rows) / 2;
  const c = Math.floor((x - ox) / size);
  const r = Math.floor((y - oy) / size);
  if (c < 0 || r < 0 || c >= maze.cols || r >= maze.rows) return null;
  return { c, r };
}

export function drawMinimap(context, world, rect, time) {
  const state = world.state;
  const maze = state.maze;
  const pad = 10;
  const size = Math.min((rect.w - pad * 2) / maze.cols, (rect.h - pad * 2) / maze.rows);
  const ox = rect.x + (rect.w - size * maze.cols) / 2;
  const oy = rect.y + (rect.h - size * maze.rows) / 2;

  context.save();
  context.beginPath();
  context.rect(rect.x, rect.y, rect.w, rect.h);
  context.clip();
  context.fillStyle = '#060b15';
  context.fillRect(rect.x, rect.y, rect.w, rect.h);

  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      const index = r * maze.cols + c;
      if (!state.explored[index]) continue;
      const x = ox + c * size;
      const y = oy + r * size;
      context.fillStyle = state.visited[index] ? '#1b2c4c' : '#132039';
      context.fillRect(x, y, size, size);
    }
  }

  // Walls between explored cells, thin so the chart reads as a map rather than a grid.
  context.strokeStyle = 'rgba(110, 140, 190, 0.5)';
  context.lineWidth = Math.max(0.6, size * 0.09);
  context.beginPath();
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      if (!state.explored[r * maze.cols + c]) continue;
      const x = ox + c * size;
      const y = oy + r * size;
      if (hasWall(maze, c, r, N)) {
        context.moveTo(x, y);
        context.lineTo(x + size, y);
      }
      if (hasWall(maze, c, r, W)) {
        context.moveTo(x, y);
        context.lineTo(x, y + size);
      }
      if (c === maze.cols - 1 && hasWall(maze, c, r, E)) {
        context.moveTo(x + size, y);
        context.lineTo(x + size, y + size);
      }
      if (r === maze.rows - 1 && hasWall(maze, c, r, S)) {
        context.moveTo(x, y + size);
        context.lineTo(x + size, y + size);
      }
    }
  }
  context.stroke();

  // The trail, faintly, so the chart shows where you have already been.
  if (state.trail.length > 1) {
    context.strokeStyle = 'rgba(255, 210, 122, 0.16)';
    context.lineWidth = Math.max(1, size * 0.16);
    context.beginPath();
    for (let i = 0; i < state.trail.length; i += 1) {
      const x = ox + (state.trail[i].c + 0.5) * size;
      const y = oy + (state.trail[i].r + 0.5) * size;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
  }

  for (const relic of state.relics) {
    if (relic.taken || !state.explored[relic.r * maze.cols + relic.c]) continue;
    const x = ox + (relic.c + 0.5) * size;
    const y = oy + (relic.r + 0.5) * size;
    context.fillStyle = PALETTE.coral;
    context.beginPath();
    context.arc(x, y, Math.max(1.6, size * 0.2), 0, Math.PI * 2);
    context.fill();
  }
  for (const pickup of state.pickups) {
    if (pickup.taken || !state.explored[pickup.r * maze.cols + pickup.c]) continue;
    const x = ox + (pickup.c + 0.5) * size;
    const y = oy + (pickup.r + 0.5) * size;
    context.fillStyle = pickup.kind === 'flare' ? PALETTE.blue : PALETTE.orange;
    context.fillRect(x - 1.4, y - 1.4, 2.8, 2.8);
  }

  // The exit is marked whether or not the wisp has found it: a mint diamond with a soft halo.
  const ex = ox + (maze.exit.c + 0.5) * size;
  const ey = oy + (maze.exit.r + 0.5) * size;
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  context.fillStyle = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  context.globalAlpha = 0.25 * pulse;
  context.beginPath();
  context.arc(ex, ey, size * 1.5, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  context.save();
  context.translate(ex, ey);
  context.rotate(Math.PI / 4);
  const diamond = Math.max(2.4, size * 0.3);
  context.fillStyle = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  context.fillRect(-diamond, -diamond, diamond * 2, diamond * 2);
  context.restore();

  if (state.waypoint) {
    const x = ox + (state.waypoint.c + 0.5) * size;
    const y = oy + (state.waypoint.r + 0.5) * size;
    context.strokeStyle = PALETTE.white;
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(x - 2, y + 4);
    context.lineTo(x - 2, y - 4);
    context.stroke();
    context.fillStyle = PALETTE.white;
    context.beginPath();
    context.moveTo(x - 2, y - 4);
    context.lineTo(x + 4, y - 1.5);
    context.lineTo(x - 2, y + 1);
    context.closePath();
    context.fill();
  }

  const px = ox + state.player.x * size;
  const py = oy + state.player.y * size;
  context.fillStyle = 'rgba(255, 210, 122, 0.28)';
  context.beginPath();
  context.arc(px, py, Math.max(4, size * 0.6), 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PALETTE.amber;
  context.beginPath();
  context.arc(px, py, Math.max(2, size * 0.24), 0, Math.PI * 2);
  context.fill();

  context.restore();
}
