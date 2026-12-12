// The maze viewport: a camera that follows the wisp, fog of war over the cells not yet explored,
// thick readable walls, the trail behind you, relics, tool pickups and the sealed or open exit.
// Drawing only: it reads the world's state and never changes the rules.

import { CELL, PALETTE, SIGHT, VIEW } from './config.js';
import { hasWall, N, E, S, W } from './maze.js';
import { roundRect, setFont, spaced, text } from './text.js';

const FLOOR_SHADES = [];
const WALL_SHADES = [];

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

for (let i = 0; i < 16; i += 1) {
  FLOOR_SHADES.push(mix(PALETTE.floor, PALETTE.floorLit, i / 15));
  WALL_SHADES.push(mix(PALETTE.wallDark, PALETTE.wallTop, i / 15));
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function shadeIndex(distance) {
  const glow = clamp(1 - distance / (SIGHT + 1.3), 0, 1);
  return Math.round(glow * 15);
}

/** Keep the camera on the wisp, but never show past the maze's edge unless it is smaller than the view. */
function cameraTarget(state) {
  const maze = state.maze;
  const width = maze.cols * CELL;
  const height = maze.rows * CELL;
  const maxX = width - VIEW.width;
  const maxY = height - VIEW.height;
  const playerX = state.player.x * CELL;
  const playerY = state.player.y * CELL;
  return {
    x: maxX < 0 ? maxX / 2 : clamp(playerX - VIEW.width / 2, 0, maxX),
    y: maxY < 0 ? maxY / 2 : clamp(playerY - VIEW.height / 2, 0, maxY),
  };
}

function drawWalls(context, state, camera, firstC, lastC, firstR, lastR) {
  const maze = state.maze;
  const bins = [];
  for (let i = 0; i < 16; i += 1) bins.push([]);
  for (let r = firstR; r <= lastR; r += 1) {
    for (let c = firstC; c <= lastC; c += 1) {
      if (!state.explored[r * maze.cols + c]) continue;
      const distance = Math.hypot(c + 0.5 - state.player.x, r + 0.5 - state.player.y);
      const bin = bins[shadeIndex(distance)];
      const x = c * CELL - camera.x;
      const y = r * CELL - camera.y;
      if (hasWall(maze, c, r, N)) bin.push(x, y, x + CELL, y);
      if (hasWall(maze, c, r, W)) bin.push(x, y, x, y + CELL);
      if (c === maze.cols - 1 && hasWall(maze, c, r, E)) bin.push(x + CELL, y, x + CELL, y + CELL);
      if (r === maze.rows - 1 && hasWall(maze, c, r, S)) bin.push(x, y + CELL, x + CELL, y + CELL);
    }
  }
  context.lineCap = 'round';
  for (let i = 0; i < 16; i += 1) {
    const segments = bins[i];
    if (segments.length === 0) continue;
    // A dark under-stroke gives the wall thickness; the lighter stroke is its lit top.
    context.strokeStyle = PALETTE.wallDark;
    context.lineWidth = 11;
    context.beginPath();
    for (let s = 0; s < segments.length; s += 4) {
      context.moveTo(segments[s], segments[s + 1]);
      context.lineTo(segments[s + 2], segments[s + 3]);
    }
    context.stroke();
    context.strokeStyle = WALL_SHADES[i];
    context.lineWidth = 6.5;
    context.beginPath();
    for (let s = 0; s < segments.length; s += 4) {
      context.moveTo(segments[s], segments[s + 1]);
      context.lineTo(segments[s + 2], segments[s + 3]);
    }
    context.stroke();
  }
}

function drawTrail(context, state, camera) {
  const trail = state.trail;
  if (trail.length < 2) return;
  context.strokeStyle = 'rgba(255, 210, 122, 0.16)';
  context.lineWidth = 3;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  context.beginPath();
  for (let i = 0; i < trail.length; i += 1) {
    const x = (trail[i].c + 0.5) * CELL - camera.x;
    const y = (trail[i].r + 0.5) * CELL - camera.y;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
}

function drawRelic(context, relic, camera, time) {
  const x = (relic.c + 0.5) * CELL - camera.x;
  const y = (relic.r + 0.5) * CELL - camera.y + Math.sin(time * 2.2 + relic.phase) * 2.5;
  context.save();
  context.translate(x, y);
  context.rotate(Math.PI / 4);
  context.shadowColor = PALETTE.coral;
  context.shadowBlur = 18;
  context.fillStyle = PALETTE.coral;
  context.fillRect(-7, -7, 14, 14);
  context.shadowBlur = 0;
  context.fillStyle = '#ffe3d9';
  context.fillRect(-2.5, -2.5, 5, 5);
  context.restore();
}

function drawPickup(context, pickup, camera, time) {
  const x = (pickup.c + 0.5) * CELL - camera.x;
  const y = (pickup.r + 0.5) * CELL - camera.y + Math.sin(time * 3 + pickup.phase) * 2;
  const color = pickup.kind === 'flare' ? PALETTE.blue : PALETTE.orange;
  context.save();
  context.translate(x, y);
  context.shadowColor = color;
  context.shadowBlur = 14;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2.4;
  if (pickup.kind === 'flare') {
    context.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 2;
      context.moveTo(Math.cos(angle) * 7, Math.sin(angle) * 7);
      context.lineTo(Math.cos(angle + Math.PI) * 7, Math.sin(angle + Math.PI) * 7);
    }
    context.stroke();
    context.beginPath();
    context.arc(0, 0, 2.6, 0, Math.PI * 2);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(-6, 6);
    context.lineTo(0, -7);
    context.lineTo(6, 6);
    context.closePath();
    context.stroke();
    context.beginPath();
    context.moveTo(0, -7);
    context.lineTo(0, 4);
    context.stroke();
  }
  context.restore();
}

function drawExit(context, state, camera, time) {
  const maze = state.maze;
  const x = (maze.exit.c + 0.5) * CELL - camera.x;
  const y = (maze.exit.r + 0.5) * CELL - camera.y;
  const color = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  context.save();
  context.translate(x, y);
  context.shadowColor = color;
  context.shadowBlur = 22 + pulse * 12;
  context.strokeStyle = color;
  context.lineWidth = 2.5;
  context.beginPath();
  context.arc(0, 0, 17 + pulse * 3, 0, Math.PI * 2);
  context.globalAlpha = 0.45;
  context.stroke();
  context.globalAlpha = 1;
  context.fillStyle = 'rgba(6, 12, 22, 0.9)';
  roundRect(context, -10, -13, 20, 26, 6);
  context.fill();
  context.stroke();
  if (state.exitOpen) {
    context.beginPath();
    context.moveTo(-4, 0);
    context.lineTo(-1, 4);
    context.lineTo(5, -4);
    context.stroke();
  } else {
    context.lineWidth = 1.6;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(-6, i * 6);
      context.lineTo(6, i * 6);
      context.stroke();
    }
  }
  context.restore();
  spaced(context, 'EXIT', x, y + 30, {
    size: 9,
    weight: '700',
    color,
    align: 'center',
    spacing: 1.6,
    alpha: 0.85,
  });
}

function drawPlayer(context, state, camera, time) {
  const p = state.player;
  const bumpT = p.bump > 0 ? p.bump / 0.16 : 0;
  const bumpOffset = Math.sin(bumpT * Math.PI) * 5;
  const x = p.x * CELL - camera.x + p.bumpDir.dx * bumpOffset;
  const y = p.y * CELL - camera.y + p.bumpDir.dy * bumpOffset;
  const bob = Math.sin(time * 4) * 1.2;
  const glow = context.createRadialGradient(x, y + bob, 2, x, y + bob, 52);
  glow.addColorStop(0, 'rgba(255, 214, 138, 0.5)');
  glow.addColorStop(0.4, 'rgba(255, 196, 110, 0.16)');
  glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y + bob, 52, 0, Math.PI * 2);
  context.fill();
  context.save();
  context.shadowColor = PALETTE.amber;
  context.shadowBlur = 16;
  context.fillStyle = PALETTE.amber;
  context.beginPath();
  context.arc(x, y + bob, 8, 0, Math.PI * 2);
  context.fill();
  context.restore();
  context.fillStyle = '#fff7e6';
  context.beginPath();
  context.arc(x, y + bob, 3.2, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(255, 210, 122, 0.55)';
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(x, y + bob, 13 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2);
  context.stroke();
}

function drawWaypoint(context, state, camera) {
  if (!state.waypoint) return;
  const x = (state.waypoint.c + 0.5) * CELL - camera.x;
  const y = (state.waypoint.r + 0.5) * CELL - camera.y;
  context.strokeStyle = 'rgba(233, 238, 251, 0.7)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x - 4, y + 8);
  context.lineTo(x - 4, y - 8);
  context.stroke();
  context.fillStyle = PALETTE.white;
  context.beginPath();
  context.moveTo(x - 4, y - 8);
  context.lineTo(x + 6, y - 4);
  context.lineTo(x - 4, y);
  context.closePath();
  context.fill();
}

function drawMessage(context, state) {
  if (state.messageT <= 0 || state.message === '') return;
  const alpha = Math.min(1, state.messageT * 2);
  context.save();
  context.globalAlpha = alpha;
  setFont(context, 15, '500');
  const width = Math.min(620, context.measureText(state.message).width + 90);
  const x = VIEW.width / 2 - width / 2;
  const y = VIEW.height - 74;
  context.fillStyle = 'rgba(8, 14, 26, 0.86)';
  roundRect(context, x, y, width, 40, 20);
  context.fill();
  context.strokeStyle = 'rgba(99, 245, 200, 0.28)';
  context.lineWidth = 1;
  context.stroke();
  text(context, state.message, VIEW.width / 2, y + 25, {
    size: 15,
    color: PALETTE.text,
    align: 'center',
    weight: '500',
  });
  context.restore();
}

export function drawMaze(context, world, ui) {
  const state = world.state;
  const maze = state.maze;
  const time = ui.time ?? 0;
  const dt = ui.dt ?? 1 / 60;
  if (!ui.camera) ui.camera = { x: 0, y: 0 };
  const target = cameraTarget(state);
  if (ui.snapCamera) {
    ui.camera.x = target.x;
    ui.camera.y = target.y;
    ui.snapCamera = false;
  } else {
    const ease = Math.min(1, dt * 14);
    ui.camera.x += (target.x - ui.camera.x) * ease;
    ui.camera.y += (target.y - ui.camera.y) * ease;
  }
  const camera = ui.camera;

  context.save();
  context.beginPath();
  context.rect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  context.clip();
  context.fillStyle = PALETTE.void;
  context.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);

  const firstC = Math.max(0, Math.floor(camera.x / CELL) - 1);
  const lastC = Math.min(maze.cols - 1, Math.floor((camera.x + VIEW.width) / CELL) + 1);
  const firstR = Math.max(0, Math.floor(camera.y / CELL) - 1);
  const lastR = Math.min(maze.rows - 1, Math.floor((camera.y + VIEW.height) / CELL) + 1);

  for (let r = firstR; r <= lastR; r += 1) {
    for (let c = firstC; c <= lastC; c += 1) {
      if (!state.explored[r * maze.cols + c]) continue;
      const distance = Math.hypot(c + 0.5 - state.player.x, r + 0.5 - state.player.y);
      const x = c * CELL - camera.x;
      const y = r * CELL - camera.y;
      context.fillStyle = FLOOR_SHADES[shadeIndex(distance)];
      context.fillRect(x, y, CELL, CELL);
      context.fillStyle = 'rgba(255, 255, 255, 0.035)';
      context.fillRect(x + CELL / 2 - 1, y + CELL / 2 - 1, 2, 2);
    }
  }

  drawWalls(context, state, camera, firstC, lastC, firstR, lastR);
  drawTrail(context, state, camera);
  for (const relic of state.relics) if (!relic.taken) drawRelic(context, relic, camera, time);
  for (const pickup of state.pickups) if (!pickup.taken) drawPickup(context, pickup, camera, time);
  drawExit(context, state, camera, time);
  drawWaypoint(context, state, camera);
  drawPlayer(context, state, camera, time);

  if (state.flareT > 0) {
    const progress = 1 - state.flareT / 0.8;
    const x = state.flareX * CELL - camera.x;
    const y = state.flareY * CELL - camera.y;
    const radius = 90 + progress * 380;
    const flash = context.createRadialGradient(x, y, 10, x, y, radius);
    flash.addColorStop(0, `rgba(124, 198, 255, ${0.28 * state.flareT})`);
    flash.addColorStop(0.6, `rgba(124, 198, 255, ${0.1 * state.flareT})`);
    flash.addColorStop(1, 'rgba(124, 198, 255, 0)');
    context.fillStyle = flash;
    context.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);
  }

  // Vignette: the maze falls away into ink at the viewport's edges.
  const vignette = context.createRadialGradient(
    VIEW.width / 2,
    VIEW.height / 2,
    VIEW.height * 0.35,
    VIEW.width / 2,
    VIEW.height / 2,
    VIEW.height * 0.78,
  );
  vignette.addColorStop(0, 'rgba(5, 8, 15, 0)');
  vignette.addColorStop(1, 'rgba(5, 8, 15, 0.72)');
  context.fillStyle = vignette;
  context.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);

  drawMessage(context, state);
  context.restore();
}
