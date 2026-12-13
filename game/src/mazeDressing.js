// Everything drawn on the parchment besides its walls: relics, wax seals and their gates, fold
// tears, blot patrols, breach scars, the exit beacon, particles and rings, the wisp, waypoints,
// the guiding thread, floor-one hints, the floor banner and the message pill. Drawing only.

import { CELL, PALETTE, VIEW } from './config.js';
import { DIRS, inBounds } from './maze.js';
import { roundRect, setFont, spaced, text } from './text.js';

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function drawTrail(context, state, camera) {
  const trail = state.trail;
  if (trail.length < 2) return;
  context.strokeStyle = 'rgba(58, 40, 24, 0.22)';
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
    const hole = context.createRadialGradient(bx, by, 1, bx, by, 18);
    hole.addColorStop(0, 'rgba(10, 6, 3, 0.75)');
    hole.addColorStop(1, 'rgba(10, 6, 3, 0)');
    context.fillStyle = hole;
    context.beginPath();
    context.arc(bx, by, 18, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(240, 163, 92, 0.9)';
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
    context.strokeStyle = 'rgba(255, 230, 168, 0.5)';
    context.lineWidth = 1;
    context.stroke();
    context.fillStyle = 'rgba(237, 220, 181, 0.7)';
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
  return { ax: a.c, ar: a.r, bx: b.c, br: b.r, x: (a.c + b.c) / 2 + 0.5, y: (a.r + b.r) / 2 + 0.5 };
}

function drawGates(context, state, camera, time) {
  for (const gate of state.gates) {
    const geo = gateGeometry(state, gate);
    if (!state.explored[geo.ar * state.maze.cols + geo.ax] && !state.explored[geo.br * state.maze.cols + geo.bx]) continue;
    const x = geo.x * CELL - camera.x;
    const y = geo.y * CELL - camera.y;
    const vertical = geo.ax !== geo.bx;
    if (gate.open) {
      context.fillStyle = 'rgba(207, 74, 62, 0.2)';
      if (vertical) context.fillRect(x - 3, y - CELL / 2 + 6, 6, CELL - 12);
      else context.fillRect(x - CELL / 2 + 6, y - 3, CELL - 12, 6);
      continue;
    }
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    context.save();
    context.shadowColor = PALETTE.wax;
    context.shadowBlur = 16 + pulse * 8;
    context.fillStyle = `rgba(207, 74, 62, ${0.6 + pulse * 0.2})`;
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
      context.strokeStyle = 'rgba(207, 74, 62, 0.35)';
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

function outwardDir(state, cell) {
  for (const dir of DIRS) {
    if (!inBounds(state.maze, cell.c + dir.dx, cell.r + dir.dy)) return dir;
  }
  const cx = (state.maze.cols - 1) / 2;
  const cy = (state.maze.rows - 1) / 2;
  return Math.abs(cell.c - cx) > Math.abs(cell.r - cy)
    ? DIRS[cell.c < cx ? 3 : 1]
    : DIRS[cell.r < cy ? 0 : 2];
}

function drawFoldMargin(context, state, cell, glyph, time, id) {
  const x = (cell.c + 0.5) * CELL;
  const y = (cell.r + 0.5) * CELL;
  const dir = outwardDir(state, cell);
  const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + id);
  context.save();
  context.translate(x, y);
  context.rotate(Math.atan2(dir.dy, dir.dx));

  // Three portal ripples, bright gilded edges.
  for (let ring = 0; ring < 3; ring += 1) {
    const radius = 12 + ring * 7 + pulse * 3;
    context.strokeStyle = `rgba(255, 230, 168, ${0.5 - ring * 0.13})`;
    context.lineWidth = ring === 0 ? 2 : 1.2;
    context.beginPath();
    context.ellipse(0, 0, radius, radius * 0.72, 0, 0, Math.PI * 2);
    context.stroke();
  }

  // A curled margin flap, opening toward the edge of the page.
  const flap = context.createLinearGradient(-14, 0, 14, 0);
  flap.addColorStop(0, '#8a5f1f');
  flap.addColorStop(0.6, '#d9b36c');
  flap.addColorStop(1, '#ffe6a8');
  context.fillStyle = flap;
  context.strokeStyle = 'rgba(58, 40, 24, 0.8)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(-16, -12);
  context.quadraticCurveTo(2, -6, 10, 0);
  context.quadraticCurveTo(2, 6, -16, 12);
  context.quadraticCurveTo(-9, 0, -16, -12);
  context.closePath();
  context.fill();
  context.stroke();

  // Torn edge.
  context.strokeStyle = '#ffe6a8';
  context.lineWidth = 1.3;
  context.beginPath();
  for (let i = 0; i <= 6; i += 1) {
    const ty = -10 + (i / 6) * 20;
    const tx = i % 2 === 0 ? 7 : 3;
    if (i === 0) context.moveTo(tx, ty);
    else context.lineTo(tx, ty);
  }
  context.stroke();

  // An arrow out of the page.
  context.fillStyle = `rgba(255, 230, 168, ${0.55 + pulse * 0.4})`;
  context.beginPath();
  context.moveTo(20, 0);
  context.lineTo(12, -5);
  context.lineTo(12, 5);
  context.closePath();
  context.fill();

  context.rotate(-Math.atan2(dir.dy, dir.dx));
  setFont(context, 9, '700', 'Georgia, serif');
  context.fillStyle = '#3a2818';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(glyph, 0, 1);
  context.restore();
}

function drawFolds(context, state, camera, time) {
  for (const fold of state.folds) {
    const glyph = fold.id === 0 ? 'I' : 'II';
    const points = [];
    for (const cell of [fold.a, fold.b]) {
      const index = cell.r * state.maze.cols + cell.c;
      if (!state.explored[index]) continue;
      context.save();
      context.translate(-camera.x, -camera.y);
      drawFoldMargin(context, state, cell, glyph, time, fold.id);
      context.restore();
      points.push({ x: (cell.c + 0.5) * CELL - camera.x, y: (cell.r + 0.5) * CELL - camera.y });
    }
    const active = state.foldT > 0 && state.foldFrom && state.foldTo;
    if (points.length === 2 || active) {
      const a = active
        ? { x: (state.foldFrom.c + 0.5) * CELL - camera.x, y: (state.foldFrom.r + 0.5) * CELL - camera.y }
        : points[0];
      const b = active
        ? { x: (state.foldTo.c + 0.5) * CELL - camera.x, y: (state.foldTo.r + 0.5) * CELL - camera.y }
        : points[1];
      if (a && b) {
        context.save();
        context.strokeStyle = active ? `rgba(255, 230, 168, ${0.55 + state.foldT})` : 'rgba(217, 179, 108, 0.4)';
        context.lineWidth = active ? 2.2 : 1.4;
        context.setLineDash([7, 6]);
        context.shadowColor = PALETTE.gold;
        context.shadowBlur = active ? 16 : 6;
        context.beginPath();
        context.moveTo(a.x, a.y);
        context.quadraticCurveTo((a.x + b.x) / 2 + 50, (a.y + b.y) / 2 - 50, b.x, b.y);
        context.stroke();
        context.restore();
        // Motion ghosts: the wisp entering one margin and emerging from the other.
        if (active) {
          for (let i = 1; i <= 5; i += 1) {
            const t = i / 6;
            const gx = a.x + (b.x - a.x) * t + Math.sin(t * Math.PI) * 34;
            const gy = a.y + (b.y - a.y) * t - Math.sin(t * Math.PI) * 34;
            const alpha = (state.foldT / 0.6) * (1 - t) * 0.55;
            context.fillStyle = `rgba(255, 210, 122, ${alpha})`;
            context.beginPath();
            context.arc(gx, gy, 5 - i * 0.6, 0, Math.PI * 2);
            context.fill();
          }
        }
      }
    }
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
  context.strokeStyle = '#6e241f';
  context.lineWidth = 1.4;
  context.strokeRect(-8.5, -8.5, 17, 17);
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
      context.moveTo(Math.cos(angle) * 8, Math.sin(angle) * 8);
      context.lineTo(Math.cos(angle + Math.PI) * 8, Math.sin(angle + Math.PI) * 8);
    }
    context.stroke();
    context.beginPath();
    context.arc(0, 0, 2.8, 0, Math.PI * 2);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(-7, 7);
    context.lineTo(0, -8);
    context.lineTo(7, 7);
    context.closePath();
    context.stroke();
    context.beginPath();
    context.moveTo(0, -8);
    context.lineTo(0, 5);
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
  const deep = state.exitOpen ? '#1f8f74' : '#9a5a22';
  const pulse = 0.5 + 0.5 * Math.sin(time * 3);
  context.save();
  context.translate(x, y);

  const beam = context.createLinearGradient(0, -12, 0, -78);
  beam.addColorStop(0, state.exitOpen ? 'rgba(95, 227, 182, 0.4)' : 'rgba(240, 163, 92, 0.32)');
  beam.addColorStop(1, 'rgba(240, 163, 92, 0)');
  context.fillStyle = beam;
  context.fillRect(-8, -78, 16, 66);

  context.shadowColor = color;
  context.shadowBlur = 30 + pulse * 14;
  context.strokeStyle = deep;
  context.fillStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(0, 0, 24 + pulse * 4, 0, Math.PI * 2);
  context.globalAlpha = 0.5;
  context.stroke();
  context.globalAlpha = 1;
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + time * 0.15;
    context.beginPath();
    context.moveTo(Math.cos(angle) * 28, Math.sin(angle) * 28);
    context.lineTo(Math.cos(angle) * (35 + pulse * 4), Math.sin(angle) * (35 + pulse * 4));
    context.stroke();
  }

  context.fillStyle = 'rgba(23, 16, 9, 0.94)';
  roundRect(context, -12, -16, 24, 32, 7);
  context.fill();
  context.stroke();
  if (state.exitOpen) {
    context.strokeStyle = PALETTE.mint;
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(-5, 0);
    context.lineTo(-1, 5);
    context.lineTo(6, -5);
    context.stroke();
  } else {
    context.strokeStyle = PALETTE.amberSoft;
    context.lineWidth = 1.8;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(-7, i * 7);
      context.lineTo(7, i * 7);
      context.stroke();
    }
  }
  context.restore();

  spaced(context, 'EXIT', x, y + 38, {
    size: 10,
    weight: '700',
    color: deep,
    align: 'center',
    spacing: 1.8,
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
    glow.addColorStop(0, 'rgba(168, 50, 82, 0.62)');
    glow.addColorStop(1, 'rgba(168, 50, 82, 0)');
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
    context.strokeStyle = 'rgba(76, 20, 38, 0.75)';
    context.lineWidth = 1.6;
    for (let i = 0; i < 5; i += 1) {
      const angle = i * 1.26 + time * 0.6;
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + Math.cos(angle) * 15, y + Math.sin(angle) * 15, x + Math.cos(angle + 0.5) * 24, y + Math.sin(angle + 0.5) * 24);
      context.stroke();
    }
    context.fillStyle = '#f3d7e0';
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
    context.arc(ring.x * CELL - camera.x, ring.y * CELL - camera.y, 8 + progress * 130, 0, Math.PI * 2);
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
  if (state.guidePath.length > 1) {
    const path = state.guidePath;
    for (let i = 1; i < path.length - 1; i += 2) {
      const cell = path[i];
      const next = path[i + 1];
      const x = (cell.c + 0.5) * CELL - camera.x;
      const y = (cell.r + 0.5) * CELL - camera.y;
      const pulse = 0.5 + 0.5 * Math.sin(time * 4 - i * 0.5);
      chevron(context, x, y, Math.atan2(next.r - cell.r, next.c - cell.c), `rgba(31, 143, 116, ${0.3 + pulse * 0.35})`, 4);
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
    chevron(context, x, y, Math.atan2(next.r - cell.r, next.c - cell.c), `rgba(217, 179, 108, ${0.45 + pulse * 0.4})`, 5);
  }
  const t = 3.6 - state.climaxT;
  context.strokeStyle = PALETTE.goldBright;
  context.globalAlpha = Math.max(0, 1 - t / 3.6) * 0.65;
  context.lineWidth = 2.5;
  context.beginPath();
  context.arc(state.climaxX * CELL - camera.x, state.climaxY * CELL - camera.y, 20 + t * 150, 0, Math.PI * 2);
  context.stroke();
  context.restore();
}

function drawBreachPreview(context, state, camera, time) {
  if (state.breaches <= 0 || state.phase !== 'play') return;
  const p = state.player;
  const dir = p.facing;
  if (!inBounds(state.maze, p.c + dir.dx, p.r + dir.dy)) return;
  const walls = [];
  for (let i = 0; i < 4; i += 1) {
    const d = DIRS[(DIRS.indexOf(dir) + i) % 4];
    if (inBounds(state.maze, p.c + d.dx, p.r + d.dy)) walls.push(d);
  }
  // The preview marks the wall the next B would open: the one faced, if there is one there.
  const faced = walls.find((d) => d === dir);
  if (!faced) return;
  const bit = faced.bit;
  const hasIt = (state.maze.walls[p.r * state.maze.cols + p.c] & bit) !== 0;
  if (!hasIt) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 6);
  const cx = (p.c + 0.5 + dir.dx * 0.5) * CELL - camera.x;
  const cy = (p.r + 0.5 + dir.dy * 0.5) * CELL - camera.y;
  const vertical = dir.dx !== 0;
  const half = CELL / 2 - 6;
  context.save();
  context.strokeStyle = `rgba(240, 163, 92, ${0.35 + pulse * 0.5})`;
  context.lineWidth = 1.5;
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
  context.strokeStyle = `rgba(255, 230, 168, ${0.5 + pulse * 0.4})`;
  context.lineWidth = 1.8;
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

  for (let i = 1; i <= 5; i += 1) {
    const point = state.trail[state.trail.length - 1 - i];
    if (!point) break;
    const tx = (point.c + 0.5) * CELL - camera.x;
    const ty = (point.r + 0.5) * CELL - camera.y;
    context.fillStyle = `rgba(240, 163, 92, ${0.18 * (1 - i / 6)})`;
    context.beginPath();
    context.arc(tx, ty, 5 - i * 0.7, 0, Math.PI * 2);
    context.fill();
  }

  const glow = context.createRadialGradient(x, y + bob, 2, x, y + bob, 64);
  glow.addColorStop(0, `rgba(255, 214, 138, ${0.6 * flicker})`);
  glow.addColorStop(0.4, 'rgba(255, 196, 110, 0.2)');
  glow.addColorStop(1, 'rgba(255, 190, 100, 0)');
  context.fillStyle = glow;
  context.beginPath();
  context.arc(x, y + bob, 64, 0, Math.PI * 2);
  context.fill();

  if (state.invuln > 0 && Math.floor(state.invuln * 12) % 2 === 0) context.globalAlpha = 0.35;
  context.save();
  context.translate(x, y + bob);
  if (p.moving) {
    const angle = Math.atan2(p.toR - p.fromR, p.toC - p.fromC);
    context.rotate(angle);
    context.scale(1.35, 0.85);
  }
  context.shadowColor = PALETTE.amber;
  context.shadowBlur = 18;
  context.fillStyle = '#e08a2e';
  context.beginPath();
  context.arc(0, 0, 9, 0, Math.PI * 2);
  context.fill();
  context.restore();
  context.fillStyle = '#fff7e6';
  context.beginPath();
  context.arc(x, y + bob, 3.6, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = `rgba(90, 60, 24, ${0.35 + 0.2 * Math.sin(time * 3)})`;
  context.lineWidth = 1.5;
  context.beginPath();
  context.arc(x, y + bob, 15 + Math.sin(time * 3) * 1.5, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = 1;

  if (state.waypoint) {
    const angle = Math.atan2(state.waypoint.r - p.r, state.waypoint.c - p.c);
    const tickX = x + Math.cos(angle) * 20;
    const tickY = y + Math.sin(angle) * 20;
    context.strokeStyle = PALETTE.inkBrown;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(x + Math.cos(angle) * 15, y + Math.sin(angle) * 15);
    context.lineTo(tickX, tickY);
    context.stroke();
    context.fillStyle = PALETTE.inkBrown;
    context.beginPath();
    context.arc(tickX, tickY, 2.2, 0, Math.PI * 2);
    context.fill();
  }
}

function drawWaypoint(context, state, camera) {
  if (!state.waypoint) return;
  const x = (state.waypoint.c + 0.5) * CELL - camera.x;
  const y = (state.waypoint.r + 0.5) * CELL - camera.y;
  context.strokeStyle = 'rgba(58, 40, 24, 0.8)';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x - 4, y + 8);
  context.lineTo(x - 4, y - 8);
  context.stroke();
  context.fillStyle = PALETTE.inkBrown;
  context.beginPath();
  context.moveTo(x - 4, y - 8);
  context.lineTo(x + 6, y - 4);
  context.lineTo(x - 4, y);
  context.closePath();
  context.fill();
}

function hintPill(context, label, x, y, alpha, kind) {
  setFont(context, 9, '700');
  const width = context.measureText(label).width + 16;
  context.globalAlpha = alpha;
  context.fillStyle = 'rgba(23, 16, 9, 0.88)';
  roundRect(context, x - width / 2, y - 9, width, 18, 9);
  context.fill();
  context.strokeStyle = kind === 'breach' ? PALETTE.amberSoft : kind === 'fold' ? PALETTE.gold : PALETTE.mint;
  context.lineWidth = 1;
  context.stroke();
  context.fillStyle = kind === 'breach' ? PALETTE.amberSoft : kind === 'fold' ? PALETTE.gold : PALETTE.mint;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(label, x, y + 0.5);
  context.globalAlpha = 1;
}

function drawHints(context, state, camera, time) {
  for (const hint of state.hints ?? []) {
    if (hint.done) continue;
    const index = hint.r * state.maze.cols + hint.c;
    if (!state.explored[index]) continue;
    const distance = Math.hypot(hint.c + 0.5 - state.player.x, hint.r + 0.5 - state.player.y);
    const alpha = clamp(1 - distance / 7, 0, 1) * (0.6 + 0.4 * Math.sin(time * 3 + hint.phase));
    if (alpha <= 0.03) continue;
    let x = (hint.c + 0.5) * CELL - camera.x;
    let y = (hint.r + 0.5) * CELL - camera.y - 20;
    if (hint.kind === 'breach') {
      x = (hint.c + 0.5 + hint.dx * 0.5) * CELL - camera.x;
      y = (hint.r + 0.5 + hint.dy * 0.5) * CELL - camera.y;
    }
    hintPill(context, hint.label, x, y, alpha, hint.kind);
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
  context.fillStyle = 'rgba(23, 16, 9, 0.92)';
  roundRect(context, x, y, width, 62, 12);
  context.fill();
  context.strokeStyle = 'rgba(217, 179, 108, 0.45)';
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
  context.fillStyle = 'rgba(23, 16, 9, 0.9)';
  roundRect(context, x, y, width, 40, 20);
  context.fill();
  context.strokeStyle = 'rgba(95, 227, 182, 0.35)';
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

export function drawDressing(context, world, camera, time) {
  const state = world.state;
  drawTrail(context, state, camera);
  drawScars(context, state, camera);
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
  drawHints(context, state, camera, time);
}

export function drawOverlay(context, world) {
  drawBanner(context, world.state);
  drawMessage(context, world.state);
}
