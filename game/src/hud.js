// The side panel: floor name, clock, steps, relics, the two tool buttons and the chart. It also
// registers the clickable regions it draws (tool buttons and the chart) on ui.hit, so the shell
// can route a click without knowing the layout.

import { FLOORS, PALETTE, PANEL } from './config.js';
import { formatNumber, formatTime, percent, seedCode } from './format.js';
import { drawMinimap } from './minimap.js';
import { roundRect, spaced, text } from './text.js';

const PAD = 24;
const X = PANEL.x + PAD;
const W = PANEL.width - PAD * 2;

function inside(rect, pointer) {
  if (!pointer) return false;
  return pointer.x >= rect.x && pointer.x <= rect.x + rect.w && pointer.y >= rect.y && pointer.y <= rect.y + rect.h;
}

function divider(context, y) {
  context.fillStyle = PALETTE.panelEdge;
  context.fillRect(X, y, W, 1);
}

function label(context, value, x, y, color = PALETTE.muted) {
  spaced(context, value, x, y, { size: 9, weight: '600', color, spacing: 1.8 });
}

function statColumn(context, name, value, x, y) {
  spaced(context, name, x, y, { size: 10, weight: '600', color: PALETTE.muted, spacing: 1.8 });
  text(context, value, x, y + 31, { size: 30, weight: '600', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.text });
}

function toolButton(context, ui, rect, kind, name, key, count, color) {
  const hover = inside(rect, ui.pointer);
  const enabled = count > 0;
  const alpha = enabled ? 1 : 0.36;
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = hover && enabled ? '#152440' : PALETTE.panelSoft;
  roundRect(context, rect.x, rect.y, rect.w, rect.h, 10);
  context.fill();
  context.strokeStyle = hover && enabled ? color : PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();

  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 2;
  if (kind === 'flare') {
    context.beginPath();
    for (let i = 0; i < 4; i += 1) {
      const angle = (i * Math.PI) / 2;
      context.moveTo(rect.x + 22 + Math.cos(angle) * 6, rect.y + 26 + Math.sin(angle) * 6);
      context.lineTo(rect.x + 22 - Math.cos(angle) * 6, rect.y + 26 - Math.sin(angle) * 6);
    }
    context.stroke();
  } else {
    context.beginPath();
    context.moveTo(rect.x + 16, rect.y + 32);
    context.lineTo(rect.x + 22, rect.y + 19);
    context.lineTo(rect.x + 28, rect.y + 32);
    context.stroke();
    context.beginPath();
    context.moveTo(rect.x + 22, rect.y + 19);
    context.lineTo(rect.x + 22, rect.y + 29);
    context.stroke();
  }

  spaced(context, name, rect.x + 38, rect.y + 22, { size: 9, weight: '700', color: PALETTE.text, spacing: 1.4 });
  text(context, `× ${count}`, rect.x + 38, rect.y + 42, { size: 15, weight: '600', family: '"Cascadia Mono", Consolas, monospace', color });
  context.strokeStyle = PALETTE.faint;
  context.lineWidth = 1;
  roundRect(context, rect.x + rect.w - 30, rect.y + 14, 18, 18, 4);
  context.stroke();
  text(context, key, rect.x + rect.w - 21, rect.y + 27, { size: 10, weight: '700', color: PALETTE.muted, align: 'center' });
  context.restore();

  ui.hit.push({ kind, x: rect.x, y: rect.y, w: rect.w, h: rect.h, enabled });
}

/** A small engraved brass compass rose beside the chart. */
function compass(context, x, y, radius) {
  context.save();
  context.translate(x, y);
  context.strokeStyle = 'rgba(169, 138, 82, 0.75)';
  context.fillStyle = 'rgba(169, 138, 82, 0.75)';
  context.lineWidth = 1;
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.stroke();
  context.beginPath();
  context.arc(0, 0, radius - 2.5, 0, Math.PI * 2);
  context.stroke();
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const inner = i % 2 === 0 ? 2 : radius - 5;
    context.beginPath();
    context.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    context.lineTo(Math.cos(angle) * (radius - 2), Math.sin(angle) * (radius - 2));
    context.stroke();
  }
  context.beginPath();
  context.moveTo(0, -radius + 3);
  context.lineTo(2.5, 0);
  context.lineTo(-2.5, 0);
  context.closePath();
  context.fill();
  spaced(context, 'N', 0, -radius - 3, { size: 6, weight: '700', color: PALETTE.brass, align: 'center', spacing: 0.5 });
  context.restore();
}

/** Ticks and tiny letters in the chart's margins, like a plate in an old atlas. */
function marginTicks(context, rect) {
  context.save();
  context.strokeStyle = 'rgba(169, 138, 82, 0.35)';
  context.lineWidth = 1;
  const marks = 6;
  for (let i = 0; i <= marks; i += 1) {
    const x = rect.x + 10 + ((rect.w - 20) * i) / marks;
    context.beginPath();
    context.moveTo(x, rect.y - 3);
    context.lineTo(x, rect.y + 2);
    context.stroke();
    if (i < marks) {
      spaced(context, String.fromCharCode(65 + i), x + (rect.w - 20) / marks / 2, rect.y - 5, {
        size: 5.5,
        weight: '600',
        color: 'rgba(169, 138, 82, 0.5)',
        align: 'center',
        spacing: 0.4,
      });
    }
  }
  for (let i = 0; i <= 4; i += 1) {
    const y = rect.y + 10 + ((rect.h - 20) * i) / 4;
    context.beginPath();
    context.moveTo(rect.x - 3, y);
    context.lineTo(rect.x + 2, y);
    context.stroke();
  }
  context.restore();
}

export function drawHud(context, world, ui) {
  const state = world.state;
  const spec = FLOORS[state.floor];

  context.fillStyle = PALETTE.panel;
  context.fillRect(PANEL.x, PANEL.y, PANEL.width, PANEL.height);
  context.fillStyle = PALETTE.panelEdge;
  context.fillRect(PANEL.x, 0, 1, PANEL.height);

  spaced(context, 'FOLDWICK', X, 38, { size: 24, weight: '600', color: PALETTE.text, spacing: 4.5 });
  spaced(context, 'A MAZE OF MARGINS', X, 56, { size: 8, weight: '600', color: PALETTE.muted, spacing: 2.4 });
  divider(context, 72);

  label(context, 'FLOOR', X, 94);
  text(context, `${state.floor + 1}`, X, 118, { size: 24, weight: '700', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.text });
  text(context, `/ ${FLOORS.length}`, X + 26, 118, { size: 14, weight: '500', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.muted });
  for (let i = 0; i < FLOORS.length; i += 1) {
    const px = X + W - (FLOORS.length - i) * 24 + 6;
    context.fillStyle = i < state.floor ? PALETTE.mintDim : i === state.floor ? PALETTE.mint : PALETTE.panelEdge;
    roundRect(context, px, 106, 18, 6, 3);
    context.fill();
  }
  text(context, spec.name, X, 136, { size: 13, family: 'Georgia, serif', color: PALETTE.gold });
  divider(context, 148);

  statColumn(context, 'TIME', formatTime(state.time), X, 170);
  statColumn(context, 'STEPS', formatNumber(state.steps), X + W / 2 + 8, 170);
  divider(context, 214);

  label(context, 'RELICS', X, 238);
  text(context, `${state.relicsTaken} / ${state.relicsTotal}`, X + W, 238, {
    size: 10,
    weight: '600',
    family: '"Cascadia Mono", Consolas, monospace',
    color: state.exitOpen ? PALETTE.mint : PALETTE.muted,
    align: 'right',
  });
  for (let i = 0; i < state.relicsTotal; i += 1) {
    const cx = X + 9 + i * 28;
    context.save();
    context.translate(cx, 258);
    context.rotate(Math.PI / 4);
    context.fillStyle = i < state.relicsTaken ? PALETTE.coral : PALETTE.panelEdge;
    context.fillRect(-6, -6, 12, 12);
    if (i < state.relicsTaken) {
      context.fillStyle = '#ffe3d9';
      context.fillRect(-2, -2, 4, 4);
    }
    context.restore();
  }
  if (state.exitOpen) {
    spaced(context, 'DOOR OPEN', X + W - 64, 262, { size: 8, weight: '700', color: PALETTE.mint, spacing: 1.4 });
  } else {
    spaced(context, 'DOOR SEALED', X + W - 70, 262, { size: 8, weight: '700', color: PALETTE.amberSoft, spacing: 1.4 });
  }
  divider(context, 278);

  label(context, 'TOOLS', X, 300);
  toolButton(context, ui, { x: X, y: 310, w: W / 2 - 4, h: 52 }, 'flare', 'FLARE', 'F', state.flares, PALETTE.blue);
  toolButton(context, ui, { x: X + W / 2 + 4, y: 310, w: W / 2 - 4, h: 52 }, 'breach', 'BREACH', 'B', state.breaches, PALETTE.orange);
  divider(context, 378);

  const explored = world.exploredCount();
  label(context, 'CHART', X, 402);
  compass(context, X + W - 62, 398, 9);
  text(context, `${percent(explored, state.maze.cols * state.maze.rows)}%`, X + W, 402, {
    size: 10,
    weight: '600',
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.muted,
    align: 'right',
  });
  const mapRect = { x: X, y: 412, w: W, h: 216 };
  context.fillStyle = '#060b15';
  roundRect(context, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  marginTicks(context, mapRect);
  drawMinimap(context, world, mapRect, ui.time ?? 0);
  ui.hit.push({ kind: 'minimap', ...mapRect });

  text(context, `SEED ${seedCode(state.seed)}`, X, 650, {
    size: 9,
    weight: '600',
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.faint,
  });
  if (state.waypoint) {
    spaced(context, 'PIN SET', X + W, 650, { size: 8, weight: '700', color: PALETTE.white, align: 'right', spacing: 1.2 });
  }

  const hints = [
    ['MOVE', 'WASD / ARROWS'],
    ['PAUSE', 'P · MUTE M'],
    ['CHART', 'CLICK TO PIN'],
  ];
  let hy = 674;
  for (const [key, value] of hints) {
    spaced(context, key, X, hy, { size: 7.5, weight: '700', color: PALETTE.faint, spacing: 1.2 });
    text(context, value, X + 52, hy, { size: 9, weight: '600', color: PALETTE.muted });
    hy += 14;
  }
}
