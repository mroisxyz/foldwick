// The maze scene: the walnut desk, the deckled parchment sheet with its gilded frame, the maze
// cells and inked walls, the raycast lamplight and the dust in it. Geometry and light only;
// relics, wax, blots and the wisp are drawn by mazeDressing.

import { CELL, LIGHT, PALETTE, SIGHT, VIEW } from './config.js';
import { castLight } from './lighting.js';
import { E, N, S, W, hasWall } from './maze.js';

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
  WALL_SHADES.push(mix('#2a1c10', '#4a3320', i / 15));
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function shadeIndex(distance) {
  const glow = clamp(1 - distance / (SIGHT + 2), 0, 1);
  return Math.max(4, Math.round(glow * 15));
}

/** The sheet lies inside the viewport with a wide desk margin all around it. */
export const SHEET = { x: 26, y: 26, w: VIEW.width - 52, h: VIEW.height - 52, inset: 28 };

export function sheetInner() {
  return { x: SHEET.x + SHEET.inset, y: SHEET.y + SHEET.inset, w: SHEET.w - SHEET.inset * 2, h: SHEET.h - SHEET.inset * 2 };
}

export function updateCamera(state, ui) {
  const maze = state.maze;
  const width = maze.cols * CELL;
  const height = maze.rows * CELL;
  const maxX = width - VIEW.width;
  const maxY = height - VIEW.height;
  const playerX = state.player.x * CELL;
  const playerY = state.player.y * CELL;
  const target = {
    x: maxX < 0 ? maxX / 2 : clamp(playerX - VIEW.width / 2, 0, maxX),
    y: maxY < 0 ? maxY / 2 : clamp(playerY - VIEW.height / 2, 0, maxY),
  };
  if (!ui.camera) ui.camera = { x: 0, y: 0 };
  if (ui.snapCamera) {
    ui.camera.x = target.x;
    ui.camera.y = target.y;
    ui.snapCamera = false;
  } else {
    const ease = Math.min(1, (ui.dt ?? 1 / 60) * 14);
    ui.camera.x += (target.x - ui.camera.x) * ease;
    ui.camera.y += (target.y - ui.camera.y) * ease;
  }
  return ui.camera;
}

let deskCanvas = null;

function ensureDesk() {
  if (deskCanvas !== null) return deskCanvas;
  const canvas = document.createElement('canvas');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const desk = canvas.getContext('2d');
  const wash = desk.createLinearGradient(0, 0, 0, VIEW.height);
  wash.addColorStop(0, '#1c130b');
  wash.addColorStop(0.55, '#150e08');
  wash.addColorStop(1, '#0c0704');
  desk.fillStyle = wash;
  desk.fillRect(0, 0, VIEW.width, VIEW.height);
  for (let y = 0; y < VIEW.height; y += 84) {
    desk.fillStyle = (y / 84) % 2 === 0 ? 'rgba(42, 27, 14, 0.35)' : 'rgba(12, 8, 4, 0.3)';
    desk.fillRect(0, y, VIEW.width, 84);
  }
  let seed = 7;
  for (let i = 0; i < 120; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const y = seed % VIEW.height;
    const length = 120 + (seed % 300);
    const x = (seed >> 9) % VIEW.width;
    desk.strokeStyle = `rgba(58, 38, 20, ${0.12 + (i % 4) * 0.04})`;
    desk.lineWidth = 1;
    desk.beginPath();
    desk.moveTo(x - length / 2, y);
    for (let step = 0; step <= 8; step += 1) {
      const px = x - length / 2 + (length * step) / 8;
      desk.lineTo(px, y + Math.sin(step * 1.3 + i) * 2.2);
    }
    desk.stroke();
  }
  deskCanvas = canvas;
  return canvas;
}

function deckledPath(context, rect) {
  context.beginPath();
  let index = 0;
  const jitter = () => {
    index += 1;
    return Math.sin(index * 12.9898) * 2.6;
  };
  for (let x = rect.x; x <= rect.x + rect.w; x += 14) {
    const y = rect.y + jitter();
    if (x === rect.x) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  for (let y = rect.y; y <= rect.y + rect.h; y += 14) context.lineTo(rect.x + rect.w + jitter(), y);
  for (let x = rect.x + rect.w; x >= rect.x; x -= 14) context.lineTo(x, rect.y + rect.h + jitter());
  for (let y = rect.y + rect.h; y >= rect.y; y -= 14) context.lineTo(rect.x + jitter(), y);
  context.closePath();
}

const STAINS = [];
{
  let seed = 91;
  for (let i = 0; i < 11; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    STAINS.push({
      x: 0.08 + ((seed >>> 8) % 84) / 100,
      y: 0.1 + ((seed >>> 16) % 80) / 100,
      rx: 30 + (seed % 70),
      ry: 18 + (seed % 40),
      alpha: 0.05 + (i % 4) * 0.02,
    });
  }
}

let backdropCanvas = null;

/** The desk and the sheet never change: paint them once, then blit the whole backdrop. */
function drawSheet(context) {
  if (backdropCanvas === null) {
    const canvas = document.createElement('canvas');
    canvas.width = VIEW.width;
    canvas.height = VIEW.height;
    paintSheet(canvas.getContext('2d'));
    backdropCanvas = canvas;
  }
  context.drawImage(backdropCanvas, 0, 0);
}

function paintSheet(context) {
  context.drawImage(ensureDesk(), 0, 0);
  context.save();
  deckledPath(context, SHEET);
  const paper = context.createRadialGradient(
    SHEET.x + SHEET.w / 2,
    SHEET.y + SHEET.h / 2,
    90,
    SHEET.x + SHEET.w / 2,
    SHEET.y + SHEET.h / 2,
    520,
  );
  paper.addColorStop(0, '#e7d1a5');
  paper.addColorStop(0.65, '#d8c096');
  paper.addColorStop(1, '#bd9f70');
  context.fillStyle = paper;
  context.fill();
  context.clip();

  for (const stain of STAINS) {
    const x = SHEET.x + stain.x * SHEET.w;
    const y = SHEET.y + stain.y * SHEET.h;
    const blot = context.createRadialGradient(x, y, 2, x, y, stain.rx);
    blot.addColorStop(0, `rgba(118, 88, 48, ${stain.alpha})`);
    blot.addColorStop(0.7, `rgba(118, 88, 48, ${stain.alpha * 0.4})`);
    blot.addColorStop(1, 'rgba(118, 88, 48, 0)');
    context.fillStyle = blot;
    context.beginPath();
    context.ellipse(x, y, stain.rx, stain.ry, stain.x * 3, 0, Math.PI * 2);
    context.fill();
  }

  // Edge shading, as if the sheet curls up from the desk.
  const edges = [
    [SHEET.x, SHEET.y, SHEET.x, SHEET.y + SHEET.h, 1, 0],
    [SHEET.x + SHEET.w, SHEET.y, SHEET.x + SHEET.w, SHEET.y + SHEET.h, -1, 0],
    [SHEET.x, SHEET.y, SHEET.x + SHEET.w, SHEET.y, 0, 1],
    [SHEET.x, SHEET.y + SHEET.h, SHEET.x + SHEET.w, SHEET.y + SHEET.h, 0, -1],
  ];
  for (const [x0, y0, x1, y1, dx, dy] of edges) {
    const edge = context.createLinearGradient(x0, y0, x0 + dx * 54, y0 + dy * 54);
    edge.addColorStop(0, 'rgba(74, 52, 28, 0.32)');
    edge.addColorStop(1, 'rgba(74, 52, 28, 0)');
    context.fillStyle = edge;
    context.fillRect(Math.min(x0, x0 + dx * 54), Math.min(y0, y0 + dy * 54), dx === 0 ? SHEET.w : 54, dy === 0 ? SHEET.h : 54);
  }
  context.restore();

  // Gilded rule and a fine ink rule inside it.
  context.save();
  context.strokeStyle = 'rgba(176, 138, 78, 0.7)';
  context.lineWidth = 1.8;
  context.strokeRect(SHEET.x + 10, SHEET.y + 10, SHEET.w - 20, SHEET.h - 20);
  context.strokeStyle = 'rgba(90, 66, 41, 0.55)';
  context.lineWidth = 1;
  context.strokeRect(SHEET.x + 15, SHEET.y + 15, SHEET.w - 30, SHEET.h - 30);
  context.restore();
  drawCorners(context);
  context.save();
  context.globalAlpha = 0.055;
  context.fillStyle = ensureGrain(context);
  context.fillRect(0, 0, VIEW.width, VIEW.height);
  context.restore();
}

let grainPattern = null;

function ensureGrain(context) {
  if (grainPattern !== null) return grainPattern;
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
    const value = 200 + (seed % 55);
    image.data[i * 4] = value;
    image.data[i * 4 + 1] = value - 8;
    image.data[i * 4 + 2] = value - 24;
    image.data[i * 4 + 3] = 255;
  }
  grain.putImageData(image, 0, 0);
  grainPattern = context.createPattern(canvas, 'repeat');
  return grainPattern;
}

function drawCorners(context) {
  const corners = [
    [SHEET.x + 22, SHEET.y + 22, 1, 1],
    [SHEET.x + SHEET.w - 22, SHEET.y + 22, -1, 1],
    [SHEET.x + 22, SHEET.y + SHEET.h - 22, 1, -1],
    [SHEET.x + SHEET.w - 22, SHEET.y + SHEET.h - 22, -1, -1],
  ];
  context.save();
  context.strokeStyle = 'rgba(176, 138, 78, 0.65)';
  context.fillStyle = 'rgba(176, 138, 78, 0.65)';
  context.lineWidth = 1;
  for (const [x, y, sx, sy] of corners) {
    context.beginPath();
    context.moveTo(x, y + sy * 16);
    context.lineTo(x, y);
    context.lineTo(x + sx * 16, y);
    context.stroke();
    context.beginPath();
    context.moveTo(x + sx * 8, y);
    context.lineTo(x + sx * 13, y + sy * 5);
    context.lineTo(x + sx * 8, y + sy * 10);
    context.lineTo(x + sx * 3, y + sy * 5);
    context.closePath();
    context.fill();
  }
  context.restore();
}

function drawCells(context, state, camera, firstC, lastC, firstR, lastR) {
  const maze = state.maze;
  for (let r = firstR; r <= lastR; r += 1) {
    for (let c = firstC; c <= lastC; c += 1) {
      const index = r * maze.cols + c;
      if (!state.explored[index]) continue;
      const age = state.revealAge[index];
      const reveal = age < 0 ? 1 : Math.min(1, age);
      const distance = Math.hypot(c + 0.5 - state.player.x, r + 0.5 - state.player.y);
      const x = c * CELL - camera.x;
      const y = r * CELL - camera.y;
      context.globalAlpha = reveal;
      context.fillStyle = FLOOR_SHADES[shadeIndex(distance)];
      context.fillRect(x, y, CELL, CELL);
      context.fillStyle = 'rgba(58, 40, 24, 0.06)';
      context.fillRect(x + CELL / 2 - 1, y + CELL / 2 - 1, 2, 2);
      context.globalAlpha = 1;
    }
  }
}

function drawWalls(context, state, camera, firstC, lastC, firstR, lastR) {
  const maze = state.maze;
  const bins = [];
  for (let i = 0; i < 16; i += 1) bins.push([]);
  for (let r = firstR; r <= lastR; r += 1) {
    for (let c = firstC; c <= lastC; c += 1) {
      const index = r * maze.cols + c;
      if (!state.explored[index]) continue;
      if (state.revealAge[index] >= 0 && state.revealAge[index] < 0.35) continue;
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
    const strokeAll = (color, width, offsetX = 0, offsetY = 0) => {
      context.strokeStyle = color;
      context.lineWidth = width;
      context.beginPath();
      for (let s = 0; s < segments.length; s += 4) {
        context.moveTo(segments[s] + offsetX, segments[s + 1] + offsetY);
        context.lineTo(segments[s + 2] + offsetX, segments[s + 3] + offsetY);
      }
      context.stroke();
    };
    strokeAll('rgba(18, 11, 5, 0.9)', 13);
    strokeAll(WALL_SHADES[i], 7.5);
    strokeAll(`rgba(217, 179, 108, ${0.18 + (i / 15) * 0.32})`, 1.4, -1.4, -1.4);
  }
}

let lightCanvas = null;
let lightContext = null;
const LIGHT_SCALE = 0.5;

function ensureLight() {
  if (lightCanvas === null) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = Math.ceil(VIEW.width * LIGHT_SCALE);
    lightCanvas.height = Math.ceil(VIEW.height * LIGHT_SCALE);
    lightContext = lightCanvas.getContext('2d');
  }
  return { canvas: lightCanvas, context: lightContext };
}

export function drawLight(context, state, camera, time) {
  const { canvas, context: light } = ensureLight();
  const sx = state.player.x * CELL - camera.x;
  const sy = state.player.y * CELL - camera.y;
  const flicker = 1 + Math.sin(time * 7.3) * LIGHT.flicker + Math.sin(time * 12.9 + 1.7) * LIGHT.flicker * 0.6;
  const radius = LIGHT.radius * (state.dimT > 0 ? 0.58 : 1) * flicker;
  const points = castLight(state.maze, state.player.x, state.player.y, radius, LIGHT.rays);

  light.setTransform(LIGHT_SCALE, 0, 0, LIGHT_SCALE, 0, 0);
  light.clearRect(0, 0, VIEW.width, VIEW.height);
  light.fillStyle = 'rgba(24, 13, 5, 0.55)';
  light.fillRect(0, 0, VIEW.width, VIEW.height);

  function polygon(target) {
    target.beginPath();
    target.moveTo(sx, sy);
    for (const point of points) target.lineTo(point.x * CELL - camera.x, point.y * CELL - camera.y);
    target.closePath();
  }

  light.globalCompositeOperation = 'destination-out';
  light.save();
  const punch = light.createRadialGradient(sx, sy, 4, sx, sy, radius * CELL);
  punch.addColorStop(0, 'rgba(0, 0, 0, 1)');
  punch.addColorStop(0.55, 'rgba(0, 0, 0, 0.94)');
  punch.addColorStop(0.82, 'rgba(0, 0, 0, 0.55)');
  punch.addColorStop(1, 'rgba(0, 0, 0, 0)');
  polygon(light);
  light.fillStyle = punch;
  light.fill();
  light.restore();

  light.globalCompositeOperation = 'lighter';
  light.save();
  const warm = light.createRadialGradient(sx, sy, 2, sx, sy, radius * CELL * 0.9);
  warm.addColorStop(0, 'rgba(255, 206, 130, 0.16)');
  warm.addColorStop(0.6, 'rgba(255, 180, 100, 0.06)');
  warm.addColorStop(1, 'rgba(255, 180, 100, 0)');
  polygon(light);
  light.fillStyle = warm;
  light.fill();
  light.restore();
  light.globalCompositeOperation = 'source-over';

  context.drawImage(canvas, VIEW.x, VIEW.y, VIEW.width, VIEW.height);
}

export function drawDust(context, state, camera, time) {
  for (let i = 0; i < 38; i += 1) {
    const orbit = 0.5 + ((i * 37) % 100) / 100 * 3.4;
    const angle = i * 2.399 + time * (0.06 + (i % 3) * 0.02);
    const x = state.player.x + Math.cos(angle) * orbit;
    const y = state.player.y + Math.sin(angle * 1.3) * orbit * 0.7;
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (!inBounds(state.maze, c, r) || !state.explored[r * state.maze.cols + c]) continue;
    const alpha = (0.08 + 0.12 * (0.5 + 0.5 * Math.sin(time * 2 + i))) * (1 - orbit / 4.2);
    context.fillStyle = `rgba(120, 84, 34, ${alpha})`;
    context.beginPath();
    context.arc(x * CELL - camera.x, y * CELL - camera.y, 0.9 + (i % 3) * 0.4, 0, Math.PI * 2);
    context.fill();
  }
}

function inBounds(maze, c, r) {
  return c >= 0 && r >= 0 && c < maze.cols && r < maze.rows;
}

export function drawVignette(context) {
  const vignette = context.createRadialGradient(
    VIEW.width / 2,
    VIEW.height / 2,
    VIEW.height * 0.35,
    VIEW.width / 2,
    VIEW.height / 2,
    VIEW.height * 0.8,
  );
  vignette.addColorStop(0, 'rgba(10, 6, 3, 0)');
  vignette.addColorStop(1, 'rgba(10, 6, 3, 0.55)');
  context.fillStyle = vignette;
  context.fillRect(0, 0, VIEW.width, VIEW.height);
}

export function drawTerrain(context, world, camera) {
  drawSheet(context);
  const state = world.state;
  const maze = state.maze;
  const firstC = Math.max(0, Math.floor(camera.x / CELL) - 1);
  const lastC = Math.min(maze.cols - 1, Math.floor((camera.x + VIEW.width) / CELL) + 1);
  const firstR = Math.max(0, Math.floor(camera.y / CELL) - 1);
  const lastR = Math.min(maze.rows - 1, Math.floor((camera.y + VIEW.height) / CELL) + 1);
  context.save();
  const inner = sheetInner();
  context.beginPath();
  context.rect(inner.x, inner.y, inner.w, inner.h);
  context.clip();
  drawCells(context, state, camera, firstC, lastC, firstR, lastR);
  drawWalls(context, state, camera, firstC, lastC, firstR, lastR);
  context.restore();
}
