// The full-screen overlays: title, pause, floor cleared and the final escape. Each one draws its
// own card and buttons and registers the buttons on ui.hit, so the shell only has to act on the
// kind of a clicked region. The floor-cleared breakdown eases in with ui.clearT.

import { FIELD, FLOORS, PALETTE, SCORE } from './config.js';
import { formatNumber, formatSigned, formatTime, seedCode } from './format.js';
import { roundRect, spaced, text } from './text.js';

function inside(rect, pointer) {
  if (!pointer) return false;
  return pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h;
}

function dim(context, alpha = 0.78) {
  context.fillStyle = `rgba(5, 8, 15, ${alpha})`;
  context.fillRect(0, 0, FIELD.width, FIELD.height);
}

function easeOut(t) {
  const v = Math.min(1, Math.max(0, t));
  return 1 - (1 - v) ** 3;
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
    size: 10,
    weight: '700',
    color: primary ? PALETTE.mint : PALETTE.text,
    align: 'center',
    spacing: 2,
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
  spaced(context, 'FOLDWICK', cx, 222, { size: 88, weight: '700', family: 'Georgia, serif', color: PALETTE.text, align: 'center', spacing: 9 });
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
  dim(context, 0.68);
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
  dim(context, 0.7);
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

function drawWin(context, world, ui) {
  const state = world.state;
  dim(context, 0.84);
  const cx = FIELD.width / 2;

  // A soft engraved seal behind the summary, so the screen does not read as a dark void.
  const halo = context.createRadialGradient(cx, 360, 30, cx, 360, 330);
  halo.addColorStop(0, 'rgba(99, 245, 200, 0.1)');
  halo.addColorStop(0.55, 'rgba(99, 245, 200, 0.035)');
  halo.addColorStop(1, 'rgba(99, 245, 200, 0)');
  context.fillStyle = halo;
  context.fillRect(0, 0, FIELD.width, FIELD.height);
  context.save();
  context.translate(cx, 372);
  context.strokeStyle = 'rgba(47, 143, 120, 0.32)';
  context.lineWidth = 1;
  for (let ring = 0; ring < 3; ring += 1) {
    context.beginPath();
    context.arc(0, 0, 64 + ring * 26, 0, Math.PI * 2);
    context.stroke();
  }
  for (let tick = 0; tick < 32; tick += 1) {
    const angle = (tick / 32) * Math.PI * 2;
    const inner = tick % 4 === 0 ? 38 : 52;
    context.beginPath();
    context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    context.lineTo(Math.cos(angle) * 76, Math.sin(angle) * 76);
    context.stroke();
  }
  context.restore();

  spaced(context, 'ESCAPED', cx, 178, { size: 62, weight: '700', family: 'Georgia, serif', color: PALETTE.mint, align: 'center', spacing: 8 });
  text(context, 'Five floors folded behind you.', cx, 212, { size: 16, family: 'Georgia, serif', color: PALETTE.muted, align: 'center' });

  const stats = [
    ['TIME', formatTime(state.time)],
    ['STEPS', formatNumber(state.steps)],
    ['SCORE', formatNumber(state.score)],
  ];
  const width = 220;
  const startX = cx - (width * stats.length) / 2;
  for (let i = 0; i < stats.length; i += 1) {
    const x = startX + i * width + width / 2;
    spaced(context, stats[i][0], x, 272, { size: 9, weight: '700', color: PALETTE.faint, align: 'center', spacing: 1.8 });
    text(context, stats[i][1], x, 304, {
      size: 26,
      weight: '700',
      family: '"Cascadia Mono", Consolas, monospace',
      color: PALETTE.text,
      align: 'center',
    });
  }

  let maxScore = 0;
  for (let i = 0; i < FLOORS.length; i += 1) {
    maxScore += SCORE.floorBase + FLOORS[i].relics * SCORE.perRelic + FLOORS[i].par * SCORE.perSecondPar;
  }
  const ratio = state.score / maxScore;
  const grade = ratio >= 0.85 ? 'S' : ratio >= 0.7 ? 'A' : ratio >= 0.5 ? 'B' : 'C';
  const color = gradeColor(grade);
  spaced(context, 'RUN GRADE', cx, 344, { size: 9, weight: '700', color: PALETTE.faint, align: 'center', spacing: 1.8 });
  text(context, grade, cx, 386, { size: 34, weight: '700', family: 'Georgia, serif', color, align: 'center' });

  const chipWidth = 90;
  const gap = 8;
  const totalWidth = FLOORS.length * chipWidth + (FLOORS.length - 1) * gap;
  let chipX = cx - totalWidth / 2;
  for (let i = 0; i < FLOORS.length; i += 1) {
    const result = state.floorResults[i];
    context.fillStyle = 'rgba(17, 28, 51, 0.9)';
    roundRect(context, chipX, 412, chipWidth, 42, 8);
    context.fill();
    context.strokeStyle = result ? gradeColor(result.grade) : PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
    text(context, `F${i + 1}`, chipX + 10, 428, { size: 9, weight: '700', color: PALETTE.muted });
    text(context, result ? result.grade : '-', chipX + chipWidth - 10, 430, { size: 15, weight: '700', family: 'Georgia, serif', color: result ? gradeColor(result.grade) : PALETTE.faint, align: 'right' });
    text(context, result ? formatNumber(result.score) : '', chipX + 10, 446, { size: 9, family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.faint });
    chipX += chipWidth + gap;
  }

  button(context, ui, { x: cx - 232, y: 486, w: 148, h: 48 }, 'NEW SEED', 'newSeed', { primary: true });
  button(context, ui, { x: cx - 74, y: 486, w: 148, h: 48 }, 'REPLAY SEED', 'replaySeed');
  button(context, ui, { x: cx + 84, y: 486, w: 148, h: 48 }, 'COPY CODE', 'copySeed');

  spaced(context, `SEED ${seedCode(state.seed)}`, cx, 574, { size: 16, weight: '700', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.gold, align: 'center', spacing: 2 });
  text(context, ui.copyNote > 0 ? 'seed code copied' : 'the same code replays this exact run', cx, 596, {
    size: 10,
    color: ui.copyNote > 0 ? PALETTE.mint : PALETTE.faint,
    align: 'center',
  });
  text(context, `best ${formatNumber(ui.best)}`, cx, 640, {
    size: 10,
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.faint,
    align: 'center',
  });
}

export function drawScreens(context, world, screen, ui) {
  if (screen === 'title') drawTitle(context, world, ui);
  else if (screen === 'paused') drawPaused(context, world, ui);
  else if (screen === 'clear') drawClear(context, world, ui);
  else if (screen === 'win') drawWin(context, world, ui);
}
