// The full-screen overlays: title, pause, floor cleared and the final illuminated folio. Each
// one draws its own card and buttons and registers the buttons on ui.hit, so the shell only has
// to act on the kind of a clicked region. The floor-cleared breakdown eases in with ui.clearT.

import { FIELD, FLOORS, PALETTE, SCORE } from './config.js';
import { formatNumber, formatSigned, formatTime, seedCode } from './format.js';
import { roundRect, spaced, text } from './text.js';

function inside(rect, pointer) {
  if (!pointer) return false;
  return pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h;
}

function dim(context, alpha = 0.6) {
  context.fillStyle = `rgba(10, 6, 3, ${alpha})`;
  context.fillRect(0, 0, FIELD.width, FIELD.height);
}

function easeOut(t) {
  const v = Math.min(1, Math.max(0, t));
  return 1 - (1 - v) ** 3;
}

function button(context, ui, rect, label, kind, options = {}) {
  const { primary = false, enabled = true, light = false } = options;
  const hover = enabled && inside(rect, ui.pointer);
  context.save();
  context.globalAlpha = enabled ? 1 : 0.4;
  if (light) {
    context.fillStyle = primary ? (hover ? '#3a2818' : '#2f2113') : hover ? 'rgba(255, 246, 226, 0.8)' : 'rgba(239, 220, 176, 0.55)';
    context.strokeStyle = primary ? PALETTE.gold : hover ? '#8a5f1f' : 'rgba(138, 95, 31, 0.55)';
  } else {
    context.fillStyle = primary ? (hover ? '#3a2a16' : '#2b1d10') : hover ? '#2a1c10' : '#1a120a';
    context.strokeStyle = primary ? (hover ? PALETTE.gold : PALETTE.brass) : hover ? PALETTE.muted : PALETTE.panelEdge;
  }
  roundRect(context, rect.x, rect.y, rect.w, rect.h, 12);
  context.fill();
  context.lineWidth = 1.5;
  context.stroke();
  spaced(context, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 4, {
    size: 10,
    weight: '700',
    color: light ? (primary ? PALETTE.goldBright : '#3a2818') : primary ? PALETTE.gold : PALETTE.text,
    align: 'center',
    spacing: 2,
  });
  context.restore();
  if (enabled) ui.hit.push({ kind, ...rect });
}

function gradeColor(grade) {
  if (grade === 'S') return PALETTE.gold;
  if (grade === 'A') return '#1f8f74';
  if (grade === 'B') return '#c07a2a';
  return '#b04a3a';
}

function drawTitle(context, world, ui) {
  dim(context, 0.68);
  const cx = FIELD.width / 2;
  spaced(context, 'FOLDWICK', cx, 222, { size: 88, weight: '700', family: 'Georgia, serif', color: PALETTE.gold, align: 'center', spacing: 9 });
  spaced(context, 'A MAZE OF MARGINS', cx, 260, { size: 12, weight: '600', color: PALETTE.mint, align: 'center', spacing: 5 });
  text(context, 'The stacks remember every wrong turn.', cx, 310, {
    size: 19,
    family: 'Georgia, serif',
    color: PALETTE.muted,
    align: 'center',
  });
  text(context, 'Five floors. Wax gates, folded margins, and a blot that keeps its loop.', cx, 338, {
    size: 12,
    color: PALETTE.faint,
    align: 'center',
  });

  const controls = [
    ['MOVE', 'WASD or arrow keys'],
    ['FLARE', 'F  ·  unfolds the chart'],
    ['BREACH', 'B  ·  opens one wall'],
    ['FOLD', 'push at a gilded margin'],
    ['PIN', 'click the chart'],
    ['PAUSE', 'P  ·  M mutes'],
  ];
  let y = 384;
  for (const [key, value] of controls) {
    spaced(context, key, cx - 200, y, { size: 9, weight: '700', color: PALETTE.faint, spacing: 1.6 });
    text(context, value, cx - 130, y, { size: 14, weight: '500', color: PALETTE.text });
    y += 25;
  }

  button(context, ui, { x: cx - 105, y: 548, w: 210, h: 58 }, 'BEGIN THE DESCENT', 'start', { primary: true });
  text(context, `five floors · seed ${seedCode(world.state.seed)} · best ${formatNumber(ui.best)}`, cx, 650, {
    size: 11,
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.faint,
    align: 'center',
  });
}

function drawPaused(context, world, ui) {
  dim(context, 0.55);
  const card = { x: 430, y: 210, w: 420, h: 300 };
  context.fillStyle = PALETTE.panel;
  roundRect(context, card.x, card.y, card.w, card.h, 18);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  spaced(context, 'PAUSED', FIELD.width / 2, 270, { size: 30, weight: '700', color: PALETTE.text, align: 'center', spacing: 6 });
  text(context, 'The maze waits. It is patient.', FIELD.width / 2, 300, { size: 13, color: PALETTE.muted, align: 'center' });
  text(context, `floor ${world.state.floor + 1} · seed ${seedCode(world.state.seed)}`, FIELD.width / 2, 322, {
    size: 10,
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.faint,
    align: 'center',
  });
  button(context, ui, { x: 500, y: 344, w: 280, h: 50 }, 'RESUME', 'resume', { primary: true });
  button(context, ui, { x: 500, y: 408, w: 280, h: 46 }, 'RESTART THE RUN', 'restart');
}

function drawClear(context, world, ui) {
  const state = world.state;
  const clearT = ui.clearT ?? 2;
  dim(context, 0.58);
  const card = { x: 386, y: 96, w: 508, h: 528 };
  context.fillStyle = PALETTE.panel;
  roundRect(context, card.x, card.y, card.w, card.h, 20);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  const cx = FIELD.width / 2;

  const head = easeOut(clearT / 0.3);
  context.globalAlpha = head;
  spaced(context, `FLOOR ${state.floor + 1} CLEARED`, cx, 160, { size: 20, weight: '700', color: PALETTE.text, align: 'center', spacing: 4 });
  text(context, FLOORS[state.floor].name, cx, 182, { size: 12, family: 'Georgia, serif', color: PALETTE.gold, align: 'center' });
  context.globalAlpha = 1;

  const color = gradeColor(state.grade);
  const pop = easeOut(clearT / 0.36);
  context.save();
  context.translate(cx, 248);
  context.scale(0.7 + pop * 0.3, 0.7 + pop * 0.3);
  context.globalAlpha = pop;
  context.shadowColor = color;
  context.shadowBlur = 26;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, 50, 0, Math.PI * 2);
  context.stroke();
  context.restore();
  context.globalAlpha = pop;
  text(context, state.grade, cx, 264, { size: 50, weight: '700', family: 'Georgia, serif', color, align: 'center' });
  context.globalAlpha = 1;

  const relicBonus = state.relicsTaken * SCORE.perRelic;
  const timeBonus = state.floorScore - SCORE.floorBase - relicBonus + state.stepTax - state.toolBonus;
  const rows = [
    ['BASE', formatNumber(SCORE.floorBase)],
    [`RELICS × ${state.relicsTaken}`, formatSigned(relicBonus)],
    ['TIME', formatSigned(timeBonus)],
    ['STEP TAX', formatSigned(-state.stepTax)],
    ['TOOLS LEFT', formatSigned(state.toolBonus)],
    ['TIME · STEPS', `${formatTime(state.floorTime)} · ${formatNumber(state.floorSteps)}`],
  ];
  let y = 330;
  for (let i = 0; i < rows.length; i += 1) {
    const appear = easeOut((clearT - 0.12 - i * 0.07) / 0.22);
    if (appear <= 0) { y += 24; continue; }
    context.globalAlpha = appear;
    spaced(context, rows[i][0], card.x + 64 + (1 - appear) * 10, y, { size: 9, weight: '700', color: PALETTE.faint, spacing: 1.6 });
    text(context, rows[i][1], card.x + card.w - 64, y, {
      size: 14,
      weight: '600',
      family: '"Cascadia Mono", Consolas, monospace',
      color: PALETTE.text,
      align: 'right',
    });
    context.globalAlpha = 1;
    y += 24;
  }
  const finalAppear = easeOut((clearT - 0.55) / 0.3);
  context.globalAlpha = finalAppear;
  context.fillStyle = PALETTE.panelEdge;
  context.fillRect(card.x + 64, y - 8, card.w - 128, 1);
  spaced(context, 'FLOOR SCORE', card.x + 64, y + 22, { size: 9, weight: '700', color: PALETTE.mint, spacing: 1.6 });
  const shown = Math.round(state.floorScore * finalAppear);
  text(context, formatNumber(shown), card.x + card.w - 64, y + 24, {
    size: 18,
    weight: '700',
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.mint,
    align: 'right',
  });
  text(context, `TOTAL ${formatNumber(state.score)}`, cx, y + 54, { size: 12, color: PALETTE.muted, align: 'center' });
  context.globalAlpha = 1;

  const last = state.floor + 1 >= FLOORS.length;
  button(context, ui, { x: cx - 130, y: 548, w: 260, h: 52 }, last ? 'FINAL RESULTS' : 'NEXT FLOOR', 'advance', { primary: true });
}

function parchmentPage(context) {
  const page = { x: 170, y: 48, w: 940, h: 624 };
  context.save();
  const paper = context.createRadialGradient(page.x + page.w / 2, page.y + page.h / 2, 80, page.x + page.w / 2, page.y + page.h / 2, 620);
  paper.addColorStop(0, '#f4e3bb');
  paper.addColorStop(0.72, '#e6d0a4');
  paper.addColorStop(1, '#ceb181');
  roundRect(context, page.x, page.y, page.w, page.h, 6);
  context.fillStyle = paper;
  context.fill();
  context.strokeStyle = 'rgba(176, 138, 78, 0.85)';
  context.lineWidth = 2;
  roundRect(context, page.x + 8, page.y + 8, page.w - 16, page.h - 16, 4);
  context.stroke();
  context.strokeStyle = 'rgba(90, 66, 41, 0.5)';
  context.lineWidth = 1;
  roundRect(context, page.x + 14, page.y + 14, page.w - 28, page.h - 28, 3);
  context.stroke();
  // Corner ornaments.
  context.strokeStyle = 'rgba(90, 66, 41, 0.55)';
  for (const [x, y, sx, sy] of [
    [page.x + 24, page.y + 24, 1, 1],
    [page.x + page.w - 24, page.y + 24, -1, 1],
    [page.x + 24, page.y + page.h - 24, 1, -1],
    [page.x + page.w - 24, page.y + page.h - 24, -1, -1],
  ]) {
    context.beginPath();
    context.moveTo(x, y + sy * 20);
    context.lineTo(x, y);
    context.lineTo(x + sx * 20, y);
    context.stroke();
    context.beginPath();
    context.arc(x + sx * 8, y + sy * 8, 4, 0, Math.PI * 2);
    context.stroke();
  }
  context.restore();
  return page;
}

function waxSeal(context, x, y, grade) {
  const radius = 42;
  context.save();
  context.translate(x, y);
  const wax = context.createRadialGradient(-8, -10, 4, 0, 0, radius);
  wax.addColorStop(0, '#e06a58');
  wax.addColorStop(0.7, '#b13c33');
  wax.addColorStop(1, '#7a241f');
  context.fillStyle = wax;
  context.beginPath();
  for (let i = 0; i <= 24; i += 1) {
    const angle = (i / 24) * Math.PI * 2;
    const wobble = radius + Math.sin(i * 2.7) * 2.2;
    const px = Math.cos(angle) * wobble;
    const py = Math.sin(angle) * wobble * 0.94;
    if (i === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  }
  context.closePath();
  context.fill();
  context.strokeStyle = 'rgba(255, 230, 168, 0.85)';
  context.lineWidth = 2;
  context.beginPath();
  context.arc(0, 0, radius - 8, 0, Math.PI * 2);
  context.stroke();
  context.strokeStyle = 'rgba(122, 36, 31, 0.9)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(0, 0, radius - 14, 0, Math.PI * 2);
  context.stroke();
  text(context, grade, 0, 14, { size: 44, weight: '700', family: 'Georgia, serif', color: PALETTE.goldBright, align: 'center' });
  // Ribbon tails.
  context.fillStyle = '#8f2f28';
  context.beginPath();
  context.moveTo(-12, radius - 4);
  context.lineTo(-26, radius + 28);
  context.lineTo(-8, radius + 22);
  context.closePath();
  context.fill();
  context.beginPath();
  context.moveTo(12, radius - 4);
  context.lineTo(28, radius + 26);
  context.lineTo(10, radius + 22);
  context.closePath();
  context.fill();
  context.restore();
}

function routeMap(context, state, rect) {
  const maze = state.maze;
  const pad = 8;
  const size = Math.min((rect.w - pad * 2) / maze.cols, (rect.h - pad * 2) / maze.rows);
  const ox = rect.x + (rect.w - size * maze.cols) / 2;
  const oy = rect.y + (rect.h - size * maze.rows) / 2;
  context.save();
  context.fillStyle = 'rgba(216, 192, 150, 0.55)';
  roundRect(context, rect.x, rect.y, rect.w, rect.h, 6);
  context.fill();
  context.strokeStyle = 'rgba(138, 95, 31, 0.55)';
  context.lineWidth = 1;
  context.stroke();
  context.strokeStyle = 'rgba(138, 95, 31, 0.45)';
  context.lineWidth = 0.8;
  context.beginPath();
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      const x = ox + c * size;
      const y = oy + r * size;
      const walls = maze.walls[r * maze.cols + c];
      if (walls & 1) { context.moveTo(x, y); context.lineTo(x + size, y); }
      if (walls & 8) { context.moveTo(x, y); context.lineTo(x, y + size); }
      if (c === maze.cols - 1 && walls & 2) { context.moveTo(x + size, y); context.lineTo(x + size, y + size); }
      if (r === maze.rows - 1 && walls & 4) { context.moveTo(x, y + size); context.lineTo(x + size, y + size); }
    }
  }
  context.stroke();
  context.strokeStyle = '#8a5f1f';
  context.lineWidth = 2;
  context.lineJoin = 'round';
  context.beginPath();
  for (let i = 0; i < state.trail.length; i += 1) {
    const x = ox + (state.trail[i].c + 0.5) * size;
    const y = oy + (state.trail[i].r + 0.5) * size;
    if (i === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.stroke();
  const exitX = ox + (maze.exit.c + 0.5) * size;
  const exitY = oy + (maze.exit.r + 0.5) * size;
  context.fillStyle = '#1f8f74';
  context.beginPath();
  context.arc(exitX, exitY, 3, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawWin(context, world, ui) {
  const state = world.state;
  dim(context, 0.42);
  const page = parchmentPage(context);
  const cx = FIELD.width / 2;

  spaced(context, 'FOLDWICK', cx, 96, { size: 14, weight: '700', family: 'Georgia, serif', color: '#8a5f1f', align: 'center', spacing: 4 });
  spaced(context, 'ESCAPED', cx, 154, { size: 56, weight: '700', family: 'Georgia, serif', color: '#3a2818', align: 'center', spacing: 8 });
  text(context, 'Five floors folded behind you.', cx, 180, { size: 15, family: 'Georgia, serif', color: '#7a5f3e', align: 'center' });
  context.fillStyle = 'rgba(138, 95, 31, 0.55)';
  context.fillRect(cx - 220, 196, 440, 1);
  context.fillStyle = '#8a5f1f';
  context.save();
  context.translate(cx, 196);
  context.rotate(Math.PI / 4);
  context.fillRect(-3.5, -3.5, 7, 7);
  context.restore();

  let maxScore = 0;
  for (let i = 0; i < FLOORS.length; i += 1) {
    maxScore += SCORE.floorBase + FLOORS[i].relics * SCORE.perRelic + FLOORS[i].par * SCORE.perSecondPar;
  }
  const ratio = state.score / maxScore;
  const grade = ratio >= 0.85 ? 'S' : ratio >= 0.7 ? 'A' : ratio >= 0.5 ? 'B' : 'C';

  const stats = [
    ['SCORE', formatNumber(state.score)],
    ['TIME', formatTime(state.time)],
    ['STEPS', formatNumber(state.steps)],
    ['SEED', seedCode(state.seed)],
  ];
  const column = 200;
  const startX = cx - (column * stats.length) / 2;
  for (let i = 0; i < stats.length; i += 1) {
    const x = startX + i * column + column / 2;
    spaced(context, stats[i][0], x, 228, { size: 9, weight: '700', color: '#8a5f1f', align: 'center', spacing: 1.8 });
    text(context, stats[i][1], x, 254, {
      size: 20,
      weight: '700',
      family: i === 3 ? 'Georgia, serif' : '"Cascadia Mono", Consolas, monospace',
      color: '#3a2818',
      align: 'center',
    });
  }

  waxSeal(context, cx, 320, grade);

  const medal = 18;
  const gap = 22;
  const total = FLOORS.length * medal * 2 + (FLOORS.length - 1) * gap;
  let mx = cx - total / 2 + medal;
  for (let i = 0; i < FLOORS.length; i += 1) {
    const result = state.floorResults[i];
    context.fillStyle = 'rgba(239, 220, 176, 0.8)';
    context.beginPath();
    context.arc(mx, 398, medal, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = result ? gradeColor(result.grade) : 'rgba(138, 95, 31, 0.4)';
    context.lineWidth = 2;
    context.stroke();
    text(context, `F${i + 1}`, mx, 392, { size: 8, weight: '700', color: '#7a5f3e', align: 'center' });
    text(context, result ? result.grade : '-', mx, 404, { size: 12, weight: '700', family: 'Georgia, serif', color: result ? gradeColor(result.grade) : '#8a5f1f', align: 'center' });
    if (i < FLOORS.length - 1) {
      context.strokeStyle = 'rgba(138, 95, 31, 0.45)';
      context.lineWidth = 1;
      context.beginPath();
      context.moveTo(mx + medal, 398);
      context.lineTo(mx + medal + gap, 398);
      context.stroke();
    }
    mx += medal * 2 + gap;
  }

  routeMap(context, state, { x: cx - 190, y: 432, w: 380, h: 116 });
  text(context, 'the last floor, in gold', cx, 560, { size: 10, family: 'Georgia, serif', color: '#8a5f1f', align: 'center' });

  button(context, ui, { x: cx - 292, y: 578, w: 184, h: 46 }, 'NEW SEED', 'newSeed', { primary: true, light: true });
  button(context, ui, { x: cx - 92, y: 578, w: 184, h: 46 }, 'REPLAY SEED', 'replaySeed', { light: true });
  button(context, ui, { x: cx + 108, y: 578, w: 184, h: 46 }, 'COPY CODE', 'copySeed', { light: true });

  text(context, ui.copyNote > 0 ? 'seed code copied' : `seed ${seedCode(state.seed)} · best ${formatNumber(ui.best)}`, cx, 648, {
    size: 10,
    family: '"Cascadia Mono", Consolas, monospace',
    color: ui.copyNote > 0 ? '#1f8f74' : '#7a5f3e',
    align: 'center',
  });
  text(context, `page ${state.floor + 1} of ${FLOORS.length}`, page.x + page.w - 44, page.y + page.h - 34, {
    size: 9,
    family: 'Georgia, serif',
    color: 'rgba(90, 66, 41, 0.65)',
    align: 'right',
  });
}

export function drawScreens(context, world, screen, ui) {
  if (screen === 'title') drawTitle(context, world, ui);
  else if (screen === 'paused') drawPaused(context, world, ui);
  else if (screen === 'clear') drawClear(context, world, ui);
  else if (screen === 'win') drawWin(context, world, ui);
}
