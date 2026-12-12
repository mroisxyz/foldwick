// The full-screen overlays: title, pause, floor cleared and the final escape. Each one draws its
// own card and buttons and registers the buttons on ui.hit, so the shell only has to act on the
// kind of a clicked region.

import { FIELD, FLOORS, PALETTE, SCORE } from './config.js';
import { formatNumber, formatSigned, formatTime } from './format.js';
import { roundRect, spaced, text } from './text.js';

function inside(rect, pointer) {
  if (!pointer) return false;
  return pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h;
}

function dim(context, alpha = 0.78) {
  context.fillStyle = `rgba(5, 8, 15, ${alpha})`;
  context.fillRect(0, 0, FIELD.width, FIELD.height);
}

function button(context, ui, rect, label, kind, options = {}) {
  const { primary = false, enabled = true } = options;
  const hover = enabled && inside(rect, ui.pointer);
  context.save();
  context.globalAlpha = enabled ? 1 : 0.4;
  context.fillStyle = primary ? (hover ? '#1d3a3d' : '#12282b') : hover ? '#17233b' : '#101a2d';
  roundRect(context, rect.x, rect.y, rect.w, rect.h, 12);
  context.fill();
  context.strokeStyle = primary ? (hover ? PALETTE.mint : PALETTE.mintDim) : hover ? PALETTE.muted : PALETTE.panelEdge;
  context.lineWidth = 1.5;
  context.stroke();
  spaced(context, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 4, {
    size: 11,
    weight: '700',
    color: primary ? PALETTE.mint : PALETTE.text,
    align: 'center',
    spacing: 2.4,
  });
  context.restore();
  if (enabled) ui.hit.push({ kind, ...rect });
}

function gradeColor(grade) {
  if (grade === 'S') return PALETTE.mint;
  if (grade === 'A') return PALETTE.blue;
  if (grade === 'B') return PALETTE.amber;
  return PALETTE.coral;
}

function drawTitle(context, world, ui) {
  dim(context, 0.8);
  const cx = FIELD.width / 2;
  spaced(context, 'FOLDWICK', cx, 232, { size: 88, weight: '700', family: 'Georgia, serif', color: PALETTE.text, align: 'center', spacing: 9 });
  spaced(context, 'A MAZE OF MARGINS', cx, 270, { size: 12, weight: '600', color: PALETTE.mint, align: 'center', spacing: 5 });
  text(context, 'The stacks remember every wrong turn.', cx, 322, {
    size: 19,
    family: 'Georgia, serif',
    color: PALETTE.muted,
    align: 'center',
  });

  const controls = [
    ['MOVE', 'WASD or arrow keys'],
    ['FLARE', 'F  ·  unfolds the chart'],
    ['BREACH', 'B  ·  opens one wall'],
    ['PIN', 'click the chart'],
    ['PAUSE', 'P  ·  M mutes'],
  ];
  let y = 382;
  for (const [key, value] of controls) {
    spaced(context, key, cx - 200, y, { size: 9, weight: '700', color: PALETTE.faint, spacing: 1.6 });
    text(context, value, cx - 130, y, { size: 14, weight: '500', color: PALETTE.text });
    y += 26;
  }

  button(context, ui, { x: cx - 105, y: 540, w: 210, h: 58 }, 'BEGIN THE DESCENT', 'start', { primary: true });
  text(context, `five floors · seed ${world.state.seed} · best ${formatNumber(ui.best)}`, cx, 646, {
    size: 11,
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.faint,
    align: 'center',
  });
}

function drawPaused(context, ui) {
  dim(context, 0.68);
  const card = { x: 430, y: 218, w: 420, h: 286 };
  context.fillStyle = PALETTE.panel;
  roundRect(context, card.x, card.y, card.w, card.h, 18);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  spaced(context, 'PAUSED', FIELD.width / 2, 278, { size: 30, weight: '700', color: PALETTE.text, align: 'center', spacing: 6 });
  text(context, 'The maze waits. It is patient.', FIELD.width / 2, 308, { size: 13, color: PALETTE.muted, align: 'center' });
  button(context, ui, { x: 500, y: 344, w: 280, h: 50 }, 'RESUME', 'resume', { primary: true });
  button(context, ui, { x: 500, y: 408, w: 280, h: 46 }, 'RESTART THE RUN', 'restart');
}

function drawClear(context, world, ui) {
  const state = world.state;
  dim(context, 0.7);
  const card = { x: 386, y: 96, w: 508, h: 528 };
  context.fillStyle = PALETTE.panel;
  roundRect(context, card.x, card.y, card.w, card.h, 20);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  const cx = FIELD.width / 2;

  spaced(context, `FLOOR ${state.floor + 1} CLEARED`, cx, 160, { size: 20, weight: '700', color: PALETTE.text, align: 'center', spacing: 4 });
  text(context, state.exitOpen ? 'The door gave way.' : 'A way through.', cx, 184, { size: 13, color: PALETTE.muted, align: 'center' });

  const color = gradeColor(state.grade);
  context.save();
  context.shadowColor = color;
  context.shadowBlur = 26;
  context.strokeStyle = color;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(cx, 250, 52, 0, Math.PI * 2);
  context.stroke();
  context.restore();
  text(context, state.grade, cx, 268, { size: 52, weight: '700', family: 'Georgia, serif', color, align: 'center' });

  const relicBonus = state.relicsTaken * SCORE.perRelic;
  const timeBonus = state.floorScore - SCORE.floorBase - relicBonus + state.stepTax;
  const rows = [
    ['BASE', formatNumber(SCORE.floorBase)],
    [`RELICS × ${state.relicsTaken}`, formatSigned(relicBonus)],
    ['TIME', formatSigned(timeBonus)],
    ['STEP TAX', formatSigned(-state.stepTax)],
    ['FLOOR TIME', formatTime(state.floorTime)],
    ['FLOOR STEPS', formatNumber(state.floorSteps)],
  ];
  let y = 330;
  for (const [key, value] of rows) {
    spaced(context, key, card.x + 64, y, { size: 9, weight: '700', color: PALETTE.faint, spacing: 1.6 });
    text(context, value, card.x + card.w - 64, y, {
      size: 14,
      weight: '600',
      family: '"Cascadia Mono", Consolas, monospace',
      color: PALETTE.text,
      align: 'right',
    });
    y += 24;
  }
  context.fillStyle = PALETTE.panelEdge;
  context.fillRect(card.x + 64, y - 8, card.w - 128, 1);
  spaced(context, 'FLOOR SCORE', card.x + 64, y + 22, { size: 9, weight: '700', color: PALETTE.mint, spacing: 1.6 });
  text(context, formatNumber(state.floorScore), card.x + card.w - 64, y + 24, {
    size: 18,
    weight: '700',
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.mint,
    align: 'right',
  });
  text(context, `TOTAL ${formatNumber(state.score)}`, cx, y + 54, { size: 12, color: PALETTE.muted, align: 'center' });

  const last = state.floor + 1 >= FLOORS.length;
  button(context, ui, { x: cx - 130, y: 548, w: 260, h: 52 }, last ? 'FINAL RESULTS' : 'NEXT FLOOR', 'advance', { primary: true });
}

function drawWin(context, world, ui) {
  const state = world.state;
  dim(context, 0.82);
  const cx = FIELD.width / 2;
  spaced(context, 'ESCAPED', cx, 214, { size: 64, weight: '700', family: 'Georgia, serif', color: PALETTE.mint, align: 'center', spacing: 8 });
  text(context, 'Five floors folded behind you.', cx, 250, { size: 16, family: 'Georgia, serif', color: PALETTE.muted, align: 'center' });

  const stats = [
    ['TIME', formatTime(state.time)],
    ['STEPS', formatNumber(state.steps)],
    ['SCORE', formatNumber(state.score)],
  ];
  const width = 220;
  const startX = cx - (width * stats.length) / 2;
  for (let i = 0; i < stats.length; i += 1) {
    const x = startX + i * width + width / 2;
    spaced(context, stats[i][0], x, 342, { size: 9, weight: '700', color: PALETTE.faint, align: 'center', spacing: 1.8 });
    text(context, stats[i][1], x, 374, {
      size: 26,
      weight: '700',
      family: '"Cascadia Mono", Consolas, monospace',
      color: PALETTE.text,
      align: 'center',
    });
  }

  // A small rosette: rings and ticks drawn from the run's own numbers.
  context.save();
  context.translate(cx, 470);
  context.strokeStyle = PALETTE.mintDim;
  context.lineWidth = 1;
  for (let ring = 0; ring < 3; ring += 1) {
    context.beginPath();
    context.arc(0, 0, 34 + ring * 14, 0, Math.PI * 2);
    context.stroke();
  }
  for (let tick = 0; tick < 24; tick += 1) {
    const angle = (tick / 24) * Math.PI * 2;
    const inner = tick % 3 === 0 ? 20 : 28;
    context.beginPath();
    context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    context.lineTo(Math.cos(angle) * 46, Math.sin(angle) * 46);
    context.stroke();
  }
  context.restore();

  button(context, ui, { x: cx - 120, y: 566, w: 240, h: 54 }, 'RUN IT AGAIN', 'restart', { primary: true });
  text(context, `seed ${state.seed}`, cx, 654, { size: 10, family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.faint, align: 'center' });
}

export function drawScreens(context, world, screen, ui) {
  if (screen === 'title') drawTitle(context, world, ui);
  else if (screen === 'paused') drawPaused(context, ui);
  else if (screen === 'clear') drawClear(context, world, ui);
  else if (screen === 'win') drawWin(context, world, ui);
}
