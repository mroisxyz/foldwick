// The maze viewport: a camera that follows the wisp, fog of war over the cells not yet explored,
// thick readable walls, the trail behind you, relics, wax seals and their gates, fold tears,
// blot patrols, breach previews and a real raycast lamplight composited over it all.
// Drawing only: it reads the world's state and never changes the rules.

import { CELL, LIGHT, PALETTE, SIGHT, VIEW } from './config.js';
import { castLight } from './lighting.js';
import { E, N, S, W, hasWall, inBounds } from './maze.js';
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
  const glow = clamp(1 - distance / (SIGHT + 2), 0, 1);
  return Math.max(5, Math.round(glow * 15));
}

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
      context.fillStyle = 'rgba(255, 255, 255, 0.035)';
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
  context.strokeStyle = 'rgba(255, 210, 122, 0.18)';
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

function drawScars(context, state, camera) {
  for (const scar of state.scars) {
    const bx = (scar.c + 0.5 + scar.dx * 0.5) * CELL - camera.x;
    const by = (scar.r + 0.5 + scar.dy * 0.5) * CELL - camera.y;
    const vertical = scar.dx !== 0;
    const half = CELL / 2 - 5;
    context.save();
    context.strokeStyle = 'rgba(232, 194, 122, 0.85)';
    context.lineWidth = 2;
    context.beginPath();
    const steps = 6;
    for (let i = 0; i <= steps; i += 1) {
      const t = -half + (i / steps) * half * 2;
      const wobble = (i % 2 === 0 ? 1 : -1) * (2 + (i % 3));
      const x = vertical ? bx + wobble : bx + t;
      const y = vertical ? by + t : by + wobble;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.strokeStyle = 'rgba(255, 230, 168, 0.4)';
    context.lineWidth = 1;
    context.stroke();
    // Paper curls on either side of the tear.
    context.fillStyle = 'rgba(216, 199, 163, 0.5)';
    for (const side of [-1, 1]) {
      const px = vertical ? bx + side * 5 : bx + side * 8;
      const py = vertical ? by + side * 8 : by + side * 5;
      context.beginPath();
      context.moveTo(px, py);
      context.lineTo(px + (vertical ? 6 : 0), py + (vertical ? 0 : 6));
      context.lineTo(px + (vertical ? 2 : -4), py + (vertical ? -4 : 2));
      context.closePath();
      context.fill();
    }
    context.restore();
  }
}

function gateGeometry(state, gate) {
  const a = { c: gate.a % state.maze.cols, r: Math.floor(gate.a / state.maze.cols) };
  const b = { c: gate.b % state.maze.cols, r: Math.floor(gate.b / state.maze.cols) };
  const midC = (a.c + b.c) / 2 + 0.5;
  const midR = (a.r + b.r) / 2 + 0.5;
  return { ax: a.c, ar: a.r, bx: b.c, br: b.r, x: midC, y: midR };
}

function drawGates(context, state, camera, time) {
  for (const gate of state.gates) {
    const geo = gateGeometry(state, gate);
    if (!state.explored[geo.ar * state.maze.cols + geo.ax] && !state.explored[geo.br * state.maze.cols + geo.bx]) continue;
    const x = geo.x * CELL - camera.x;
    const y = geo.y * CELL - camera.y;
    const vertical = geo.ax !== geo.bx;
    if (gate.open) {
      context.fillStyle = 'rgba(224, 87, 79, 0.18)';
      if (vertical) context.fillRect(x - 3, y - CELL / 2 + 6, 6, CELL - 12);
      else context.fillRect(x - CELL / 2 + 6, y - 3, CELL - 12, 6);
      continue;
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    context.save();
    context.shadowColor = PALETTE.wax;
    context.shadowBlur = 14 + pulse * 8;
    context.fillStyle = `rgba(224, 87, 79, ${0.55 + pulse * 0.2})`;
    if (vertical) context.fillRect(x - 5, y - CELL / 2 + 4, 10, CELL - 8);
    else context.fillRect(x - CELL / 2 + 4, y - 5, CELL - 8, 10);
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.waxDark;
    context.beginPath();
    context.arc(x, y, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.wax;
    context.beginPath();
    context.arc(x, y, 3.4, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawSeals(context, state, camera, time) {
  for (const seal of state.seals) {
    const index = seal.r * state.maze.cols + seal.c;
    if (!state.explored[index]) continue;
    const x = (seal.c + 0.5) * CELL - camera.x;
    const y = (seal.r + 0.5) * CELL - camera.y + Math.sin(time * 2 + seal.phase) * 2;
    context.save();
    if (seal.taken) {
      context.strokeStyle = 'rgba(224, 87, 79, 0.3)';
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, 11, 0, Math.PI * 2);
      context.stroke();
    } else {
      context.shadowColor = PALETTE.wax;
      context.shadowBlur = 22;
      context.fillStyle = PALETTE.wax;
      context.beginPath();
      context.arc(x, y, 12, 0, Math.PI * 2);
      context.fill();
      context.shadowBlur = 0;
      context.strokeStyle = PALETTE.waxDark;
      context.lineWidth = 1.8;
      context.beginPath();
      context.arc(x, y, 7, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = '#ffd9cf';
      context.beginPath();
      context.arc(x - 3, y - 3, 2, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }
}

function drawFolds(context, state, camera, time) {
  for (const fold of state.folds) {
    const glyph = fold.id === 0 ? 'I' : 'II';
    for (const cell of [fold.a, fold.b]) {
      const index = cell.r * state.maze.cols + cell.c;
      if (!state.explored[index]) continue;
      const x = (cell.c + 0.5) * CELL - camera.x;
      const y = (cell.r + 0.5) * CELL - camera.y;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + fold.id);
      context.save();
      context.translate(x, y);
      context.strokeStyle = `rgba(232, 194, 122, ${0.55 + pulse * 0.35})`;
      context.lineWidth = 1.6;
      context.setLineDash([3, 3]);
      context.beginPath();
      context.arc(0, 0, 16 + pulse * 3, 0, Math.PI * 2);
      context.stroke();
      context.setLineDash([]);
      context.beginPath();
      const tears = 7;
      for (let i = 0; i <= tears; i += 1) {
        const angle = -0.9 + (i / tears) * 1.8;
        const radius = i % 2 === 0 ? 14 : 8;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.stroke();
      setFont(context, 9, '700', 'Georgia, serif');
      context.fillStyle = PALETTE.gold;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(glyph, 0, 1);
      context.restore();
    }
  }
  if (state.foldT > 0 && state.foldFrom && state.foldTo) {
    const alpha = state.foldT / 0.6;
    const ax = (state.foldFrom.c + 0.5) * CELL - camera.x;
    const ay = (state.foldFrom.r + 0.5) * CELL - camera.y;
    const bx = (state.foldTo.c + 0.5) * CELL - camera.x;
    const by = (state.foldTo.r + 0.5) * CELL - camera.y;
    context.save();
    context.strokeStyle = `rgba(232, 194, 122, ${alpha * 0.65})`;
    context.lineWidth = 2;
    context.setLineDash([8, 7]);
    context.beginPath();
    context.moveTo(ax, ay);
    context.quadraticCurveTo((ax + bx) / 2 + 60, (ay + by) / 2 - 40, bx, by);
    context.stroke();
    context.restore();
  }
}

function drawRelic(context, relic, camera, time) {
  const x = (relic.c + 0.5) * CELL - camera.x;
  const y = (relic.r + 0.5) * CELL - camera.y + Math.sin(time * 2.2 + relic.phase) * 2.5;
  context.save();
  context.translate(x, y);
  context.rotate(Math.PI / 4);
  context.shadowColor = PALETTE.coral;
  context.shadowBlur = 26;
  context.fillStyle = PALETTE.coral;
  context.fillRect(-8.5, -8.5, 17, 17);
  context.shadowBlur = 0;
  context.fillStyle = '#ffe3d9';
  context.fillRect(-3, -3, 6, 6);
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
  const index = maze.exit.r * maze.cols + maze.exit.c;
  if (!state.explored[index]) return;
  const x = (maze.exit.c + 0.5) * CELL - camera.x;
  const y = (maze.exit.r + 0.5) * CELL - camera.y;
  const color = state.exitOpen ? PALETTE.mint : PALETTE.amberSoft;
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  context.save();
  context.translate(x, y);

  // A tall beacon: the exit should be the brightest thing in a shrunken screenshot.
  const beam = context.createLinearGradient(0, -12, 0, -78);
  beam.addColorStop(0, state.exitOpen ? 'rgba(99, 245, 200, 0.32)' : 'rgba(240, 163, 92, 0.26)');
  beam.addColorStop(1, 'rgba(99, 245, 200, 0)');
  context.fillStyle = beam;
  context.fillRect(-7, -78, 14, 66);

  context.shadowColor = color;
  context.shadowBlur = 30 + pulse * 14;
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2.5;
  context.beginPath();
  context.arc(0, 0, 24 + pulse * 4, 0, Math.PI * 2);
  context.globalAlpha = 0.4;
  context.stroke();
  context.globalAlpha = 1;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + time * 0.15;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 28, Math.sin(angle) * 28);
    context.lineTo(Math.cos(angle) * (35 + pulse * 4), Math.sin(angle) * (35 + pulse * 4));
    context.stroke();
  }

  context.fillStyle = 'rgba(6, 12, 22, 0.92)';
  roundRect(context, -12, -16, 24, 32, 7);
  context.fill();
  context.stroke();
  if (state.exitOpen) {
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(-1, 5);
    context.lineTo(6, -5);
    context.stroke();
  } else {
    context.lineWidth = 1.8;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(-7, i * 7);
      context.lineTo(7, i * 7);
      context.stroke();
    }
  }
  context.restore();
  if (state.climaxT > 0) {
    const t = 3.6 - state.climaxT;
    context.save();
    context.strokeStyle = PALETTE.goldBright;
    context.globalAlpha = Math.max(0, 1 - t / 3.6) * 0.8;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 26 + t * 24, 0, Math.PI * 2);
    context.stroke();
    for (let i = 0; i < 6; i += 1) {
      const angle = i * 1.047 + t * 0.8;
      const radius = 12 + t * 18;
      context.fillStyle = i % 2 === 0 ? PALETTE.gold : PALETTE.mint;
      context.fillRect(x + Math.cos(angle) * radius - 1.5, y + Math.sin(angle) * radius - 1.5, 3, 3);
    }
    context.restore();
  }
  spaced(context, 'EXIT', x, y + 38, {
    size: 10,
    weight: '700',
    color,
    align: 'center',
    spacing: 1.8,
    alpha: 0.95,
  });
}

function drawSentinels(context, state, camera, time) {
  for (const sentinel of state.sentinels) {
    const from = { c: sentinel.from % state.maze.cols, r: Math.floor(sentinel.from / state.maze.cols) };
    const to = { c: sentinel.to % state.maze.cols, r: Math.floor(sentinel.to / state.maze.cols) };
    const x = (from.c + 0.5 + (to.c - from.c) * sentinel.frac) * CELL - camera.x;
    const y = (from.r + 0.5 + (to.r - from.r) * sentinel.frac) * CELL - camera.y;
    const wobble = Math.sin(time * 5 + sentinel.phase) * 1.8;
    context.save();
    const glow = context.createRadialGradient(x, y, 2, x, y, 42);
    glow.addColorStop(0, 'rgba(194, 58, 99, 0.6)');
    glow.addColorStop(1, 'rgba(194, 58, 99, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(x, y, 42, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = sentinel.hitFlash > 0 ? '#ffe3ea' : PALETTE.blot;
    for (let i = 0; i < 4; i += 1) {
      const angle = time * 1.4 + sentinel.phase + i * 1.57;
      const radius = i === 0 ? 9 : 5.5;
      context.beginPath();
      context.arc(x + Math.cos(angle) * (i === 0 ? 0 : 5) + wobble, y + Math.sin(angle) * (i === 0 ? 0 : 5), radius, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = 'rgba(194, 58, 99, 0.6)';
    context.lineWidth = 1.4;
    for (let i = 0; i < 5; i += 1) {
      const angle = i * 1.26 + time * 0.6;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + Math.cos(angle) * 15, y + Math.sin(angle) * 15, x + Math.cos(angle + 0.5) * 24, y + Math.sin(angle + 0.5) * 24);
      context.stroke();
    }
    context.fillStyle = '#12040a';
    context.beginPath();
    context.arc(x - 2, y - 1, 1.8, 0, Math.PI * 2);
    context.arc(x + 2, y - 1, 1.8, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
}

function drawParticles(context, state, camera) {
  for (const particle of state.particles) {
    const alpha = Math.max(0, particle.life / particle.max);
    context.globalAlpha = alpha;
    context.fillStyle = particle.color;
    const x = particle.x * CELL - camera.x;
    const y = particle.y * CELL - camera.y;
    context.fillRect(x - particle.size / 2, y - particle.size / 2, particle.size, particle.size);
  }
  context.globalAlpha = 1;
}

function drawRings(context, state, camera) {
  for (const ring of state.rings) {
    const progress = ring.t / ring.max;
    context.strokeStyle = ring.color;
    context.globalAlpha = Math.max(0, 1 - progress) * 0.7;
    context.lineWidth = 2.5 * (1 - progress) + 0.5;
    context.beginPath();
    context.arc(ring.x * CELL - camera.x, ring.y * CELL - camera.y, 8 + progress * 120, 0, Math.PI * 2);
    context.stroke();
  }
  context.globalAlpha = 1;
}

function chevron(context, x, y, angle, color, size) {
  context.save();
  context.translate(x, y);
  context.rotate(angle);
  context.fillStyle = color;
  context.beginPath();
  context.moveTo(size, 0);
  context.lineTo(-size * 0.6, -size * 0.8);
  context.lineTo(-size * 0.6, size * 0.8);
  context.closePath();
  context.fill();
  context.restore();
}

function drawGuides(context, state, camera, time) {
  // Once the door is open a mint thread keeps pointing the way, recomputed as you move.
  if (state.guidePath.length > 1) {
    const path = state.guidePath;
    for (let i = 1; i < path.length - 1; i += 2) {
      const cell = path[i];
      const next = path[i + 1];
      const x = (cell.c + 0.5) * CELL - camera.x;
      const y = (cell.r + 0.5) * CELL - camera.y;
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 - i * 0.5);
      chevron(context, x, y, Math.atan2(next.r - cell.r, next.c - cell.c), `rgba(99, 245, 200, ${0.12 + pulse * 0.14})`, 3.5);
    }
  }
  if (state.climaxT <= 0 || state.climaxPath.length === 0) return;
  context.save();
  for (let i = 1; i < state.climaxPath.length - 1; i += 2) {
    const cell = state.climaxPath[i];
    const next = state.climaxPath[i + 1];
    const x = (cell.c + 0.5) * CELL - camera.x;
    const y = (cell.r + 0.5) * CELL - camera.y;
    const pulse = 0.5 + 0.5 * Math.sin(time * 5 - i * 0.6);
    chevron(context, x, y, Math.atan2(next.r - cell.r, next.c - cell.c), `rgba(232, 194, 122, ${0.25 + pulse * 0.4})`, 4.5);
  }
  const t = 3.6 - state.climaxT;
  context.strokeStyle = PALETTE.goldBright;
  context.globalAlpha = Math.max(0, 1 - t / 3.6) * 0.55;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(state.climaxX * CELL - camera.x, state.climaxY * CELL - camera.y, 20 + t * 150, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawBreachPreview(context, state, camera, time) {
  if (state.breaches <= 0 || state.phase !== 'play') return;
  const p = state.player;
  const dir = p.facing;
  if (!hasWall(state.maze, p.c, p.r, dir.bit)) return;
  const nc = p.c + dir.dx;
  const nr = p.r + dir.dy;
  if (!inBounds(state.maze, nc, nr)) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  const cx = (p.c + 0.5 + dir.dx * 0.5) * CELL - camera.x;
  const cy = (p.r + 0.5 + dir.dy * 0.5) * CELL - camera.y;
  const vertical = dir.dx !== 0;
  const half = CELL / 2 - 6;
  context.save();
  context.strokeStyle = `rgba(255, 210, 122, ${0.3 + pulse * 0.5})`;
  context.lineWidth = 1.4;
  context.beginPath();
  for (let i = 0; i <= 6; i += 1) {
    const t = -half + (i / 6) * half * 2;
    const wobble = (i % 2 === 0 ? 1 : -1) * (1.5 + (i % 3));
    const x = vertical ? cx + wobble : cx + t;
    const y = vertical ? cy + t : cy + wobble;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
  context.strokeStyle = `rgba(255, 210, 122, ${0.5 + pulse * 0.4})`;
  context.lineWidth = 1.6;
  const bracket = 7;
  for (const sign of [-1, 1]) {
    const ox = vertical ? cx + sign * 10 : cx + sign * (half + 4);
    const oy = vertical ? cy + sign * (half + 4) : cy + sign * 10;
    context.beginPath();
    if (vertical) {
      context.moveTo(ox - bracket, oy);
      context.lineTo(ox, oy);
      context.lineTo(ox, oy - sign * bracket);
    } else {
      context.moveTo(ox, oy - bracket);
      context.lineTo(ox, oy);
      context.lineTo(ox - sign * bracket, oy);
    }
    context.stroke();
  }
  context.restore();
}

function drawPlayer(context, state, camera, time) {
  const p = state.player;
  const bumpT = p.bump > 0 ? p.bump / 0.16 : 0;
  const bumpOffset = Math.sin(bumpT * Math.PI) * 5;
  const x = p.x * CELL - camera.x + p.bumpDir.dx * bumpOffset;
  const y = p.y * CELL - camera.y + p.bumpDir.dy * bumpOffset;
  const bob = Math.sin(time * 4) * 1.2;
  const flicker = 0.92 + 0.08 * Math.sin(time * 9.1) + 0.04 * Math.sin(time * 17.3);

  // Ember tail: the last few cells, fading.
  for (let i = 1; i <= 5; i += 1) {
    const point = state.trail[state.trail.length - 1 - i];
    if (!point) break;
    const tx = (point.c + 0.5) * CELL - camera.x;
    const ty = (point.r + 0.5) * CELL - camera.y;
    context.fillStyle = `rgba(255, 170, 90, ${0.16 * (1 - i / 6)})`;
    context.beginPath();
    context.arc(tx, ty, 5 - i * 0.7, 0, Math.PI * 2);
    context.fill();
  }

  const glow = context.createRadialGradient(x, y + bob, 2, x, y + bob, 64);
  glow.addColorStop(0, `rgba(255, 214, 138, ${0.55 * flicker})`);
  glow.addColorStop(0.4, 'rgba(255, 196, 110, 0.19)');
  glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y + bob, 64, 0, Math.PI * 2);
  context.fill();

  if (state.invuln > 0 && Math.floor(state.invuln * 12) % 2 === 0) {
    context.globalAlpha = 0.35;
  }
  context.save();
  context.translate(x, y + bob);
  if (p.moving) {
    const angle = Math.atan2(p.toR - p.fromR, p.toC - p.fromC);
    context.rotate(angle);
    context.scale(1.35, 0.85);
  }
  context.shadowColor = PALETTE.amber;
  context.shadowBlur = 16;
  context.fillStyle = PALETTE.amber;
  context.beginPath();
  context.arc(0, 0, 8, 0, Math.PI * 2);
  context.fill();
  context.restore();
  context.fillStyle = '#fff7e6';
  context.beginPath();
  context.arc(x, y + bob, 3.2, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = `rgba(255, 210, 122, ${0.4 + 0.2 * Math.sin(time * 3)})`;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(x, y + bob, 13 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = 1;

  // A compass tick on the halo when a waypoint is pinned.
  if (state.waypoint) {
    const angle = Math.atan2(state.waypoint.r - p.r, state.waypoint.c - p.c);
    const tickX = x + Math.cos(angle) * 18;
    const tickY = y + Math.sin(angle) * 18;
    context.strokeStyle = PALETTE.white;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * 14, y + Math.sin(angle) * 14);
    context.lineTo(tickX, tickY);
    context.stroke();
    context.fillStyle = PALETTE.white;
    context.beginPath();
    context.arc(tickX, tickY, 2, 0, Math.PI * 2);
    context.fill();
  }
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

function drawLightmap(context, state, camera, time) {
  const { canvas, context: light } = ensureLight();
  const sx = state.player.x * CELL - camera.x;
  const sy = state.player.y * CELL - camera.y;
  const flicker = 1 + Math.sin(time * 7.3) * LIGHT.flicker + Math.sin(time * 12.9 + 1.7) * LIGHT.flicker * 0.6;
  const radius = LIGHT.radius * (state.dimT > 0 ? 0.58 : 1) * flicker;
  const points = castLight(state.maze, state.player.x, state.player.y, radius, LIGHT.rays);

  light.setTransform(LIGHT_SCALE, 0, 0, LIGHT_SCALE, 0, 0);
  light.clearRect(0, 0, VIEW.width, VIEW.height);
  light.fillStyle = 'rgba(3, 5, 11, 0.52)';
  light.fillRect(0, 0, VIEW.width, VIEW.height);

  function polygon(target) {
    target.beginPath();
    target.moveTo(sx, sy);
    for (const point of points) target.lineTo(point.x * CELL - camera.x, point.y * CELL - camera.y);
    target.closePath();
  }

  light.globalCompositeOperation = 'destination-out';
  light.save();
  light.filter = 'blur(2px)';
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
  warm.addColorStop(0, 'rgba(255, 196, 110, 0.15)');
  warm.addColorStop(0.6, 'rgba(255, 170, 90, 0.06)');
  warm.addColorStop(1, 'rgba(255, 170, 90, 0)');
  polygon(light);
  light.fillStyle = warm;
  light.fill();
  light.restore();
  light.globalCompositeOperation = 'source-over';

  context.drawImage(canvas, VIEW.x, VIEW.y, VIEW.width, VIEW.height);
}

function drawDust(context, state, camera, time) {
  for (let i = 0; i < 38; i += 1) {
    const orbit = 0.5 + ((i * 37) % 100) / 100 * 3.4;
    const angle = i * 2.399 + time * (0.06 + (i % 3) * 0.02);
    const x = state.player.x + Math.cos(angle) * orbit;
    const y = state.player.y + Math.sin(angle * 1.3) * orbit * 0.7;
    const c = Math.floor(x);
    const r = Math.floor(y);
    if (!inBounds(state.maze, c, r) || !state.explored[r * state.maze.cols + c]) continue;
    const alpha = (0.1 + 0.12 * (0.5 + 0.5 * Math.sin(time * 2 + i))) * (1 - orbit / 4.2);
    context.fillStyle = `rgba(232, 194, 122, ${alpha})`;
    context.beginPath();
    context.arc(x * CELL - camera.x, y * CELL - camera.y, 0.8 + (i % 3) * 0.4, 0, Math.PI * 2);
    context.fill();
  }
}

function drawBanner(context, state) {
  if (state.bannerT <= 0 || state.banner === '') return;
  const fade = Math.min(1, state.bannerT / 0.7) * Math.min(1, (4.6 - state.bannerT) / 0.25);
  const alpha = Math.max(0, Math.min(1, fade));
  const width = 560;
  const x = VIEW.width / 2 - width / 2;
  const y = 20;
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = 'rgba(8, 14, 26, 0.88)';
  roundRect(context, x, y, width, 62, 12);
  context.fill();
  context.strokeStyle = 'rgba(232, 194, 122, 0.3)';
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = PALETTE.gold;
  context.fillRect(x, y + 12, 3, 38);
  spaced(context, state.banner.toUpperCase(), x + 22, y + 26, { size: 11, weight: '700', color: PALETTE.text, spacing: 2.2 });
  text(context, state.bannerWhisper, x + 22, y + 45, { size: 12, color: PALETTE.muted });
  context.restore();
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
  const shakeX = state.shake > 0 ? Math.sin(time * 91) * state.shake * 12 : 0;
  const shakeY = state.shake > 0 ? Math.cos(time * 77) * state.shake * 9 : 0;
  const camera = { x: ui.camera.x + shakeX, y: ui.camera.y + shakeY };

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

  drawCells(context, state, camera, firstC, lastC, firstR, lastR);
  drawWalls(context, state, camera, firstC, lastC, firstR, lastR);
  drawScars(context, state, camera);
  drawTrail(context, state, camera);
  drawGates(context, state, camera, time);
  drawFolds(context, state, camera, time);
  for (const relic of state.relics) if (!relic.taken) drawRelic(context, relic, camera, time);
  for (const pickup of state.pickups) if (!pickup.taken) drawPickup(context, pickup, camera, time);
  drawSeals(context, state, camera, time);
  drawSentinels(context, state, camera, time);
  drawExit(context, state, camera, time);
  drawWaypoint(context, state, camera);
  drawBreachPreview(context, state, camera, time);
  drawGuides(context, state, camera, time);
  drawRings(context, state, camera);
  drawPlayer(context, state, camera, time);
  drawParticles(context, state, camera);

  drawLightmap(context, state, camera, time);
  drawDust(context, state, camera, time);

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
  vignette.addColorStop(1, 'rgba(5, 8, 15, 0.55)');
  context.fillStyle = vignette;
  context.fillRect(VIEW.x, VIEW.y, VIEW.width, VIEW.height);

  drawBanner(context, state);
  drawMessage(context, state);
  context.restore();
}
