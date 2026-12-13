// The chart in the side panel: every cell the wisp has seen, drawn small. The exit is always
// marked so there is a way out to aim for; relics, tool pickups, wax seals, fold tears and blot
// routes appear once their cells are explored; a pinned waypoint is a small flag.

import { PALETTE } from './config.js';
import { E, hasWall, N, S, W } from './maze.js';

function chartGeometry(rect, maze) {
  const pad = 10;
  const size = Math.min((rect.w - pad * 2) / maze.cols, (rect.h - pad * 2) / maze.rows);
  const ox = rect.x + (rect.w - size * maze.cols) / 2;
  const oy = rect.y + (rect.h - size * maze.rows) / 2;
  return { size, ox, oy };
}

export function minimapCellAt(rect, maze, x, y) {
  const { size, ox, oy } = chartGeometry(rect, maze);
  const c = Math.floor((x - ox) / size);
  const r = Math.floor((y - oy) / size);
  if (c < 0 || r < 0 || c >= maze.cols || r >= maze.rows) return null;
  return { c, r };
}

function dashedLine(context, x1, y1, x2, y2, color, dash = [3, 3], width = 1) {
  context.save();
  context.strokeStyle = color;
  context.lineWidth = width;
  context.setLineDash(dash);
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.restore();
}

export function drawMinimap(context, world, rect, time) {
  const state = world.state;
  const maze = state.maze;
  const { size, ox, oy } = chartGeometry(rect, maze);
  const at = (c, r) => ({ x: ox + (c + 0.5) * size, y: oy + (r + 0.5) * size });
  const explored = (c, r) => state.explored[r * maze.cols + c] === 1;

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
      if (!explored(c, r)) continue;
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
      const point = at(state.trail[i].c, state.trail[i].r);
      if (i === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.stroke();
  }

  // Wax seals and the gates they melt: a crimson thread once both ends are known.
  for (const gate of state.gates) {
    const ac = gate.a % maze.cols;
    const ar = Math.floor(gate.a / maze.cols);
    const bc = gate.b % maze.cols;
    const br = Math.floor(gate.b / maze.cols);
    if (!explored(ac, ar) && !explored(bc, br)) continue;
    const mid = { x: ox + ((ac + bc) / 2 + 0.5) * size, y: oy + ((ar + br) / 2 + 0.5) * size };
    if (!gate.open) {
      context.fillStyle = PALETTE.wax;
      context.fillRect(mid.x - 1.6, mid.y - 1.6, 3.2, 3.2);
    }
    const seal = state.seals.find((entry) => entry.gate === gate.id);
    if (seal && !seal.taken && explored(seal.c, seal.r)) {
      const point = at(seal.c, seal.r);
      dashedLine(context, point.x, point.y, mid.x, mid.y, gate.open ? 'rgba(224, 87, 79, 0.25)' : 'rgba(224, 87, 79, 0.7)');
      context.fillStyle = gate.open ? 'rgba(224, 87, 79, 0.4)' : PALETTE.wax;
      context.beginPath();
      context.arc(point.x, point.y, Math.max(2, size * 0.24), 0, Math.PI * 2);
      context.fill();
    }
  }

  // Fold tears: a gilded link between the two margins once both are seen.
  for (const fold of state.folds) {
    const a = at(fold.a.c, fold.a.r);
    const b = at(fold.b.c, fold.b.r);
    const seenA = explored(fold.a.c, fold.a.r);
    const seenB = explored(fold.b.c, fold.b.r);
    if (seenA && seenB) dashedLine(context, a.x, a.y, b.x, b.y, 'rgba(232, 194, 122, 0.55)', [2, 3]);
    for (const [point, seen] of [[a, seenA], [b, seenB]]) {
      if (!seen) continue;
      context.strokeStyle = PALETTE.gold;
      context.lineWidth = 1;
      context.beginPath();
      context.arc(point.x, point.y, Math.max(2.4, size * 0.3), 0, Math.PI * 2);
      context.stroke();
    }
  }

  // Blot patrols: the loop they keep and where the blot is now.
  for (const sentinel of state.sentinels) {
    context.strokeStyle = 'rgba(194, 58, 99, 0.45)';
    context.lineWidth = 1;
    context.setLineDash([2, 3]);
    context.beginPath();
    let drawing = false;
    for (let i = 0; i < sentinel.route.length; i += 1) {
      const index = sentinel.route[i];
      const c = index % maze.cols;
      const r = Math.floor(index / maze.cols);
      if (!explored(c, r)) {
        drawing = false;
        continue;
      }
      const point = at(c, r);
      if (!drawing) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
      drawing = true;
    }
    context.stroke();
    context.setLineDash([]);
    const sc = sentinel.cell % maze.cols;
    const sr = Math.floor(sentinel.cell / maze.cols);
    if (explored(sc, sr)) {
      const point = at(sc, sr);
      context.fillStyle = PALETTE.blot;
      context.beginPath();
      context.arc(point.x, point.y, Math.max(2, size * 0.26), 0, Math.PI * 2);
      context.fill();
    }
  }

  for (const relic of state.relics) {
    if (relic.taken || !explored(relic.c, relic.r)) continue;
    const point = at(relic.c, relic.r);
    context.fillStyle = PALETTE.coral;
    context.beginPath();
    context.arc(point.x, point.y, Math.max(1.6, size * 0.2), 0, Math.PI * 2);
    context.fill();
  }
  for (const pickup of state.pickups) {
    if (pickup.taken || !explored(pickup.c, pickup.r)) continue;
    const point = at(pickup.c, pickup.r);
    context.fillStyle = pickup.kind === 'flare' ? PALETTE.blue : PALETTE.orange;
    context.fillRect(point.x - 1.4, point.y - 1.4, 2.8, 2.8);
  }

  // The guiding thread once the door is open, mint on the chart.
  if (state.exitOpen && state.guidePath.length > 1) {
    context.strokeStyle = 'rgba(99, 245, 200, 0.3)';
    context.lineWidth = 1;
    context.setLineDash([1.5, 2.5]);
    context.beginPath();
    for (let i = 0; i < state.guidePath.length; i += 1) {
      const point = at(state.guidePath[i].c, state.guidePath[i].r);
      if (i === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.stroke();
    context.setLineDash([]);
  }

  // The climax route, gilded, while it lasts.
  if (state.climaxT > 0 && state.climaxPath.length > 1) {
    context.strokeStyle = `rgba(255, 230, 168, ${Math.min(1, state.climaxT / 2) * 0.7})`;
    context.lineWidth = 1.2;
    context.setLineDash([2, 2]);
    context.beginPath();
    for (let i = 0; i < state.climaxPath.length; i += 1) {
      const point = at(state.climaxPath[i].c, state.climaxPath[i].r);
      if (i === 0) context.moveTo(point.x, point.y);
      else context.lineTo(point.x, point.y);
    }
    context.stroke();
    context.setLineDash([]);
  }

  // The exit is marked whether or not the wisp has found it: a diamond with a soft halo.
  const exit = at(maze.exit.c, maze.exit.r);
  const pulse = 0.6 + 0.4 * Math.sin(time * 3);
  context.fillStyle = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  context.globalAlpha = 0.25 * pulse;
  context.beginPath();
  context.arc(exit.x, exit.y, size * 1.5, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;
  context.save();
  context.translate(exit.x, exit.y);
  context.rotate(Math.PI / 4);
  const diamond = Math.max(2.4, size * 0.3);
  context.fillStyle = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  context.fillRect(-diamond, -diamond, diamond * 2, diamond * 2);
  context.restore();

  if (state.flareT > 0) {
    const progress = 1 - state.flareT / 0.9;
    context.strokeStyle = `rgba(255, 210, 122, ${state.flareT})`;
    context.lineWidth = 1.4;
    context.beginPath();
    context.arc(ox + state.flareX * size, oy + state.flareY * size, 6 + progress * 120, 0, Math.PI * 2);
    context.stroke();
  }

  if (state.waypoint) {
    const point = at(state.waypoint.c, state.waypoint.r);
    context.strokeStyle = PALETTE.white;
    context.lineWidth = 1.2;
    context.beginPath();
    context.moveTo(point.x - 2, point.y + 4);
    context.lineTo(point.x - 2, point.y - 4);
    context.stroke();
    context.fillStyle = PALETTE.white;
    context.beginPath();
    context.moveTo(point.x - 2, point.y - 4);
    context.lineTo(point.x + 4, point.y - 1.5);
    context.lineTo(point.x - 2, point.y + 1);
    context.closePath();
    context.fill();
  }

  const player = at(state.player.x - 0.5, state.player.y - 0.5);
  context.fillStyle = 'rgba(255, 210, 122, 0.28)';
  context.beginPath();
  context.arc(player.x, player.y, Math.max(4, size * 0.6), 0, Math.PI * 2);
  context.fill();
  context.fillStyle = PALETTE.amber;
  context.beginPath();
  context.arc(player.x, player.y, Math.max(2, size * 0.24), 0, Math.PI * 2);
  context.fill();

  context.restore();
}
