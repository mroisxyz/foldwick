// The side panel: floor, clock, steps, relics, the two tool buttons and the chart. It also
// registers the clickable regions it draws (tool buttons and the chart) on ui.hit, so the shell
// can route a click without knowing the layout.

import { FLOORS, PALETTE, PANEL } from './config.js';
import { formatNumber, formatTime, percent } from './format.js';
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
  label(context, name, x, y);
  text(context, value, x, y + 30, { size: 27, weight: '600', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.text });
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

  label(context, 'FLOOR', X, 96);
  text(context, `${state.floor + 1}`, X, 122, { size: 24, weight: '700', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.text });
  text(context, `/ ${FLOORS.length}`, X + 26, 122, { size: 14, weight: '500', family: '"Cascadia Mono", Consolas, monospace', color: PALETTE.muted });
  for (let i = 0; i < FLOORS.length; i += 1) {
    const px = X + W - (FLOORS.length - i) * 24 + 6;
    context.fillStyle = i < state.floor ? PALETTE.mintDim : i === state.floor ? PALETTE.mint : PALETTE.panelEdge;
    roundRect(context, px, 110, 18, 6, 3);
    context.fill();
  }
  divider(context, 138);

  statColumn(context, 'TIME', formatTime(state.time), X, 162);
  statColumn(context, 'STEPS', formatNumber(state.steps), X + W / 2 + 8, 162);
  divider(context, 208);

  label(context, 'RELICS', X, 232);
  text(context, `${state.relicsTaken} / ${state.relicsTotal}`, X + W, 232, {
    size: 10,
    weight: '600',
    family: '"Cascadia Mono", Consolas, monospace',
    color: state.exitOpen ? PALETTE.mint : PALETTE.muted,
    align: 'right',
  });
  for (let i = 0; i < state.relicsTotal; i += 1) {
    const cx = X + 9 + i * 28;
    context.save();
    context.translate(cx, 252);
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
    spaced(context, 'DOOR OPEN', X + W - 64, 256, { size: 8, weight: '700', color: PALETTE.mint, spacing: 1.4 });
  } else {
    spaced(context, 'DOOR SEALED', X + W - 70, 256, { size: 8, weight: '700', color: PALETTE.amberSoft, spacing: 1.4 });
  }
  divider(context, 274);

  label(context, 'TOOLS', X, 296);
  toolButton(context, ui, { x: X, y: 306, w: W / 2 - 4, h: 52 }, 'flare', 'FLARE', 'F', state.flares, PALETTE.blue);
  toolButton(context, ui, { x: X + W / 2 + 4, y: 306, w: W / 2 - 4, h: 52 }, 'breach', 'BREACH', 'B', state.breaches, PALETTE.orange);
  divider(context, 374);

  const explored = world.exploredCount();
  label(context, 'CHART', X, 398);
  text(context, `${percent(explored, state.maze.cols * state.maze.rows)}%`, X + W, 398, {
    size: 10,
    weight: '600',
    family: '"Cascadia Mono", Consolas, monospace',
    color: PALETTE.muted,
    align: 'right',
  });
  const mapRect = { x: X, y: 408, w: W, h: 220 };
  context.fillStyle = '#060b15';
  roundRect(context, mapRect.x, mapRect.y, mapRect.w, mapRect.h, 10);
  context.fill();
  context.strokeStyle = PALETTE.panelEdge;
  context.lineWidth = 1;
  context.stroke();
  drawMinimap(context, world, mapRect, ui.time ?? 0);
  ui.hit.push({ kind: 'minimap', ...mapRect });
  if (state.waypoint) {
    spaced(context, 'PIN SET · CLICK CHART TO CLEAR', X, 660, { size: 7.5, weight: '600', color: PALETTE.white, spacing: 1.2 });
  } else {
    spaced(context, 'CLICK CHART TO PIN A ROUTE', X, 660, { size: 7.5, weight: '600', color: PALETTE.faint, spacing: 1.2 });
  }

  const hints = [
    ['MOVE', 'WASD / ARROWS'],
    ['PAUSE', 'P'],
    ['MUTE', ui.muted ? 'M · OFF' : 'M · ON'],
  ];
  let hy = 668;
  for (const [key, value] of hints) {
    spaced(context, key, X, hy, { size: 7.5, weight: '700', color: PALETTE.faint, spacing: 1.2 });
    text(context, value, X + 52, hy, { size: 9, weight: '600', color: PALETTE.muted });
    hy += 14;
  }
  if (ui.best > 0) {
    text(context, `BEST ${formatNumber(ui.best)}`, X + W, 710, {
      size: 9,
      weight: '600',
      family: '"Cascadia Mono", Consolas, monospace',
      color: PALETTE.faint,
      align: 'right',
    });
  }
}
