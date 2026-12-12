// The painter. It reads the world and puts it on one canvas: a pop-up paper hedge with the fox
// in it, wax seals, the red gate, ink blots, a pencil map that fills as the paper unfolds, and
// the run's clock and step count. Every shape is drawn from code - no image is ever loaded.

import { LEVELS, PALETTE, STEP_MS } from './config.js';
import { SCREEN_CLEAR, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY, mapPercent, shakeOffset } from './world.js';

/** How wide one maze tile is drawn, in CSS pixels, before the camera clamps. */
const TILE = 44;

/** Space around the drawn maze inside the canvas. */
const MARGIN = 12;

/**
 * Where the clickable HUD pieces are this frame: the ink-trail button, the minimap card and the
 * pause button. The shell uses it for mouse clicks, the renderer to draw them.
 */
export function hudLayout(width, height, world) {
  const cell = 5;
  const mapW = world.maze ? world.maze.w * cell + 24 : 170;
  const mapH = world.maze ? world.maze.h * cell + 44 : 150;
  return {
    hint: { x: 20, y: height - 76, w: 208, h: 46 },
    minimap: { x: width - 20 - mapW, y: 18, w: mapW, h: mapH },
    pause: { x: width - 60, y: height - 60, w: 40, h: 40 },
  };
}

/** A point inside a rectangle. */
export function inRect(rect, point) {
  return point.x >= rect.x && point.y >= rect.y && point.x < rect.x + rect.w && point.y < rect.y + rect.h;
}

/** Milliseconds as m:ss.t, the run's clock. */
export function formatTime(ms) {
  const total = Math.max(0, ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

/** The run's grade, from how it beat the par time the floors set. Shown as a wax stamp. */
export function rankOf(world) {
  const par = Math.max(1, world.parMs);
  const time = Math.max(1, world.elapsed);
  if (time <= par * 0.7) return 'S';
  if (time <= par) return 'A';
  if (time <= par * 1.35) return 'B';
  return 'C';
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

/**
 * A renderer on one canvas. `draw(world, ui)` paints the whole frame; it resizes the backing
 * store for the display's pixel ratio itself. ui carries { now, mapOpen, mouse, best }.
 */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let grain = null;
  let width = 0;
  let height = 0;
  let dpr = 1;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (w === width && h === height && ratio === dpr) return;
    width = w;
    height = h;
    dpr = ratio;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }

  // ---------------------------------------------------------------- paper

  /** A stippled paper texture, drawn once into an offscreen tile and reused as a pattern. */
  function grainPattern() {
    if (grain) return grain;
    const sheet = document.createElement('canvas');
    sheet.width = 160;
    sheet.height = 160;
    const g = sheet.getContext('2d');
    let seed = 1234567;
    const rand = () => {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      return (seed >>> 0) / 4294967296;
    };
    for (let i = 0; i < 900; i++) {
      const x = rand() * 160;
      const y = rand() * 160;
      const shade = rand();
      g.fillStyle = shade > 0.5 ? 'rgba(90, 72, 48, 0.05)' : 'rgba(255, 252, 240, 0.07)';
      g.fillRect(x, y, 1 + rand() * 1.4, 1 + rand() * 1.4);
    }
    grain = ctx.createPattern(sheet, 'repeat');
    return grain;
  }

  function drawPaper() {
    ctx.fillStyle = PALETTE.paper;
    ctx.fillRect(0, 0, width, height);
    const pattern = grainPattern();
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, width, height);
    }
    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75);
    vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignette.addColorStop(1, 'rgba(74, 54, 30, 0.16)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
  }

  /** A rounded rectangle path. */
  function roundRect(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  /** A paper card: warm fill, ink border, a soft drop shadow. */
  function card(x, y, w, h, radius = 10, fill = 'rgba(250, 244, 230, 0.92)') {
    ctx.save();
    ctx.shadowColor = 'rgba(60, 44, 24, 0.18)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = fill;
    roundRect(x, y, w, h, radius);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(42, 36, 30, 0.35)';
    ctx.lineWidth = 1.5;
    roundRect(x, y, w, h, radius);
    ctx.stroke();
  }

  function inkText(text, x, y, { size = 14, weight = 600, color = PALETTE.ink, align = 'left', family = 'ui-monospace, Consolas, monospace', alpha = 1 } = {}) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // ---------------------------------------------------------------- camera

  /** Where the maze sits on screen: centred on the fox, clamped so no empty paper shows beside it. */
  function cameraFor(world) {
    const maze = world.maze;
    const mazeW = maze.w * TILE;
    const mazeH = maze.h * TILE;
    const focusX = (world.player.px + 0.5) * TILE;
    const focusY = (world.player.py + 0.5) * TILE;
    let ox = width / 2 - focusX;
    let oy = height / 2 - focusY;
    ox = mazeW + MARGIN * 2 <= width ? (width - mazeW) / 2 : clamp(ox, width - mazeW - MARGIN, MARGIN);
    oy = mazeH + MARGIN * 2 <= height ? (height - mazeH) / 2 : clamp(oy, height - mazeH - MARGIN, MARGIN);
    return { ox, oy };
  }

  // ---------------------------------------------------------------- the maze

  function drawMaze(world, camera, now) {
    const maze = world.maze;
    const seen = world.seen;
    const lit = world.lit;
    const x0 = clamp(Math.floor(-camera.ox / TILE) - 1, 0, maze.w - 1);
    const y0 = clamp(Math.floor(-camera.oy / TILE) - 1, 0, maze.h - 1);
    const x1 = clamp(Math.ceil((width - camera.ox) / TILE) + 1, 0, maze.w);
    const y1 = clamp(Math.ceil((height - camera.oy) / TILE) + 1, 0, maze.h);

    // The floor first: light paper, a dot at each corner, brighter where the fox's light falls.
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * maze.w + x;
        if (maze.tiles[i] !== 0 || !seen[i]) continue;
        const sx = camera.ox + x * TILE;
        const sy = camera.oy + y * TILE;
        ctx.fillStyle = lit[i] ? '#f8efdc' : '#efe3cb';
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.fillStyle = 'rgba(120, 96, 62, 0.20)';
        ctx.fillRect(sx + 5, sy + 5, 2, 2);
        ctx.fillRect(sx + TILE - 7, sy + TILE - 7, 2, 2);
      }
    }

    // Then the hedges: a cut-paper block with a shadow under it and a lit top edge.
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * maze.w + x;
        if (maze.tiles[i] === 0) continue;
        const sx = camera.ox + x * TILE;
        const sy = camera.oy + y * TILE;
        if (!seen[i]) {
          // Unseen hedge: still folded paper, only a crease to hint at what is under it.
          ctx.fillStyle = PALETTE.paperFog;
          ctx.fillRect(sx, sy, TILE, TILE);
          ctx.strokeStyle = 'rgba(120, 100, 70, 0.10)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx, sy + TILE);
          ctx.lineTo(sx + TILE, sy);
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = 'rgba(48, 36, 20, 0.18)';
        roundRect(sx + 3, sy + 4, TILE - 4, TILE - 4, 5);
        ctx.fill();
        const litHere = lit[i];
        ctx.fillStyle = litHere ? '#3a3129' : '#4a4036';
        roundRect(sx + 1, sy + 1, TILE - 4, TILE - 4, 5);
        ctx.fill();
        ctx.strokeStyle = litHere ? 'rgba(255, 226, 160, 0.42)' : 'rgba(222, 200, 160, 0.20)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx + 5, sy + 3);
        ctx.lineTo(sx + TILE - 6, sy + 3);
        ctx.stroke();
      }
    }

    // Unexplored floor stays folded too.
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * maze.w + x;
        if (maze.tiles[i] !== 0 || seen[i]) continue;
        const sx = camera.ox + x * TILE;
        const sy = camera.oy + y * TILE;
        ctx.fillStyle = PALETTE.paperFog;
        ctx.fillRect(sx, sy, TILE, TILE);
        ctx.strokeStyle = 'rgba(120, 100, 70, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, sy + TILE);
        ctx.lineTo(sx + TILE, sy);
        ctx.stroke();
      }
    }
  }

  /** Paw prints the fox leaves on tiles it crossed, fading with the run. */
  function drawTrail(world, camera) {
    const maze = world.maze;
    for (const [key] of world.trail) {
      const x = key % maze.w;
      const y = Math.floor(key / maze.w);
      const sx = camera.ox + (x + 0.5) * TILE;
      const sy = camera.oy + (y + 0.5) * TILE;
      ctx.fillStyle = 'rgba(201, 143, 90, 0.30)';
      ctx.beginPath();
      ctx.arc(sx, sy + 6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(sx - 5, sy + 2, 2.2, 0, Math.PI * 2);
      ctx.arc(sx + 5, sy + 2, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The red gate: sealed with an ink cross until every wax seal is found, then glowing open. */
  function drawGate(world, camera, now) {
    const { x, y } = world.exit;
    const cx = camera.ox + (x + 0.5) * TILE;
    const cy = camera.oy + (y + 0.5) * TILE;
    const seen = world.seen[y * world.maze.w + x];
    const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
    if (!seen) {
      // Still worth finding: a faint red mark shows through the folded paper.
      ctx.globalAlpha = 0.25 + pulse * 0.15;
      ctx.fillStyle = PALETTE.gate;
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }
    const open = world.exitOpen;
    if (open) {
      const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * 1.3);
      glow.addColorStop(0, `rgba(255, 217, 138, ${0.34 + pulse * 0.18})`);
      glow.addColorStop(1, 'rgba(255, 217, 138, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - TILE * 1.3, cy - TILE * 1.3, TILE * 2.6, TILE * 2.6);
    }
    // The gate itself: a little arched door.
    const w = TILE * 0.62;
    const h = TILE * 0.74;
    ctx.save();
    ctx.translate(cx, cy + TILE * 0.06);
    ctx.fillStyle = 'rgba(48, 36, 20, 0.22)';
    roundRect(-w / 2 + 3, -h / 2 + 4, w, h, 7);
    ctx.fill();
    ctx.fillStyle = open ? PALETTE.gateLight : PALETTE.gate;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w / 2, -h / 2 + 10);
    ctx.arc(0, -h / 2 + 10, w / 2, Math.PI, 0);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 20, 16, 0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = open ? '#ffe6b0' : '#7e2721';
    ctx.beginPath();
    ctx.arc(0, -2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    if (!open) {
      ctx.strokeStyle = 'rgba(42, 36, 30, 0.85)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-w / 2 - 2, -h / 2 + 4);
      ctx.lineTo(w / 2 + 2, h / 2 - 2);
      ctx.moveTo(w / 2 + 2, -h / 2 + 4);
      ctx.lineTo(-w / 2 - 2, h / 2 - 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 240, 200, 0.8)';
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, h / 2 - 4);
      ctx.lineTo(-w / 2 + 4, -h / 2 + 12);
      ctx.arc(0, -h / 2 + 12, w / 2 - 4, Math.PI, Math.PI * 1.5);
      ctx.lineTo(-w / 2 + 4, h / 2 - 4);
      ctx.fill();
    }
    ctx.restore();
  }

  /** A wax seal: a warm circle with a star pressed into it, bobbing as it waits. */
  function drawSeal(seal, camera, now) {
    if (seal.taken) return;
    const cx = camera.ox + (seal.x + 0.5) * TILE;
    const bob = Math.sin(now * 0.003 + seal.bob) * 3;
    const cy = camera.oy + (seal.y + 0.5) * TILE + bob;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, TILE * 0.55);
    glow.addColorStop(0, 'rgba(242, 207, 127, 0.5)');
    glow.addColorStop(1, 'rgba(242, 207, 127, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - TILE * 0.55, cy - TILE * 0.55, TILE * 1.1, TILE * 1.1);
    ctx.fillStyle = 'rgba(48, 36, 20, 0.25)';
    ctx.beginPath();
    ctx.arc(cx + 2, cy + 3, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.seal;
    ctx.beginPath();
    ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.sealLight;
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2.5, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.seal;
    star(cx, cy, 5, 2.2, 5);
    ctx.fill();
  }

  /** A five-point star path. */
  function star(cx, cy, outer, inner, points) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const angle = (i * Math.PI) / points - Math.PI / 2;
      const x = cx + Math.cos(angle) * r;
      const y = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /** An ink blot: a wobbling dark puddle with two pale eyes, sliding between tiles. */
  function drawBlot(blot, camera, now, visible) {
    if (!visible) return;
    const cx = camera.ox + (blot.px + 0.5) * TILE;
    const cy = camera.oy + (blot.py + 0.5) * TILE;
    const wobble = now * 0.005 + blot.wobble;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = 'rgba(40, 30, 44, 0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 8, 11, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.blot;
    ctx.beginPath();
    const points = 9;
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * Math.PI * 2;
      const r = 10.5 + Math.sin(angle * 3 + wobble) * 2.2 + Math.cos(angle * 5 - wobble * 0.7) * 1.4;
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * 0.92 - 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    // Drips running off the blot.
    ctx.beginPath();
    ctx.arc(-9, 7 + Math.sin(wobble) * 1.5, 2.6, 0, Math.PI * 2);
    ctx.arc(7, 9 + Math.cos(wobble * 1.3) * 1.5, 2, 0, Math.PI * 2);
    ctx.fill();
    // Eyes: watching, never blinking.
    const lookX = 0;
    ctx.fillStyle = PALETTE.blotEye;
    ctx.beginPath();
    ctx.arc(-4, -3, 2.7, 0, Math.PI * 2);
    ctx.arc(4.5, -3.5, 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#241f28';
    ctx.beginPath();
    ctx.arc(-4 + lookX, -3, 1.2, 0, Math.PI * 2);
    ctx.arc(4.5 + lookX, -3.5, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** The paper fox: an origami body turned to its facing, bobbing as it waits and stretching as it steps. */
  function drawFox(world, camera, now) {
    const p = world.player;
    const cx = camera.ox + (p.px + 0.5) * TILE;
    const cy = camera.oy + (p.py + 0.5) * TILE;
    const moving = p.moving;
    const t = moving ? p.moveT / STEP_MS : 0;
    const bob = moving ? Math.sin(t * Math.PI) * 3 : Math.sin(now * 0.003) * 1.4;
    const facingLeft = p.facing.x < 0;
    ctx.save();
    ctx.translate(cx, cy + bob);
    if (facingLeft) ctx.scale(-1, 1);
    const squash = moving ? 1 + Math.sin(t * Math.PI) * 0.08 : 1;
    ctx.scale(1, squash);
    // Shadow.
    ctx.fillStyle = 'rgba(48, 36, 20, 0.20)';
    ctx.beginPath();
    ctx.ellipse(0, 12 - bob, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.fillStyle = PALETTE.foxDark;
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.lineTo(-17, -3 + Math.sin(now * 0.006) * 2);
    ctx.lineTo(-8, -3);
    ctx.closePath();
    ctx.fill();
    // Body (a folded triangle pair).
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(8, 8);
    ctx.lineTo(-2, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.foxLight;
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    // Head, with two ears.
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.moveTo(2, -6);
    ctx.lineTo(12, -4);
    ctx.lineTo(5, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.foxDark;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(6, -12);
    ctx.lineTo(8, -5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -4);
    ctx.lineTo(12, -10);
    ctx.lineTo(12.5, -3);
    ctx.closePath();
    ctx.fill();
    // Eye.
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(9.5, -3.6, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Dotted ink trail to the gate, drawn while the hint lasts. */
  function drawHint(world, camera, now) {
    if (world.hint.path.length === 0) return;
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.008);
    for (let i = 0; i < world.hint.path.length; i++) {
      const tile = world.hint.path[i];
      const x = camera.ox + (tile.x + 0.5) * TILE;
      const y = camera.oy + (tile.y + 0.5) * TILE;
      ctx.fillStyle = `rgba(178, 58, 52, ${0.25 + pulse * 0.35 * (1 - i / world.hint.path.length)})`;
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Paper confetti and ink splats, drifting and fading. */
  function drawParticles(world, camera) {
    for (const part of world.particles) {
      const t = part.life / part.maxLife;
      const x = camera.ox + part.x * TILE;
      const y = camera.oy + part.y * TILE;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.translate(x, y);
      ctx.rotate(part.rot);
      if (part.kind === 'ink') {
        ctx.fillStyle = PALETTE.blot;
        ctx.beginPath();
        ctx.arc(0, 0, part.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = [PALETTE.fox, PALETTE.seal, PALETTE.moss, PALETTE.gate, PALETTE.glow][Math.floor(part.tone * 5)];
        ctx.fillRect(-part.size / 2, -part.size / 2, part.size, part.size * 0.65);
      }
      ctx.restore();
    }
  }

  // ---------------------------------------------------------------- HUD

  function drawHud(world, ui, layout) {
    const now = ui.now;
    const time = formatTime(world.elapsed);
    // Floor label, top left.
    card(16, 16, 236, 52, 10);
    inkText(`FLOOR ${world.floor + 1}/${LEVELS.length}`, 30, 34, { size: 13, weight: 700 });
    inkText(LEVELS[world.floor].name, 30, 53, { size: 12, weight: 500, color: PALETTE.inkSoft, family: 'Georgia, serif' });

    // The run's clock and step count, top centre.
    card(width / 2 - 110, 16, 220, 66, 10);
    inkText(time, width / 2, 42, { size: 30, weight: 700, align: 'center' });
    inkText(`STEPS ${world.steps}`, width / 2, 66, { size: 12, weight: 600, align: 'center', color: PALETTE.inkSoft });

    // Wax seals, bottom left above the trail button.
    const sealY = height - 106;
    card(20, sealY, 208, 22, 6, 'rgba(250, 244, 230, 0.75)');
    inkText(`SEALS ${world.sealsTaken}/${world.seals.length}`, 30, sealY + 11, { size: 11, weight: 700 });
    for (let i = 0; i < world.seals.length; i++) {
      ctx.fillStyle = i < world.sealsTaken ? PALETTE.seal : 'rgba(90, 70, 45, 0.18)';
      ctx.beginPath();
      ctx.arc(150 + i * 16, sealY + 11, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // The ink-trail button: a real tool with a real price.
    const hint = layout.hint;
    const hover = ui.mouse.inside && inRect(hint, ui.mouse);
    const usable = world.hintAvailable && !world.hintUsed;
    card(hint.x, hint.y, hint.w, hint.h, 9, usable ? (hover ? 'rgba(255, 244, 220, 0.98)' : 'rgba(250, 244, 230, 0.9)') : 'rgba(220, 210, 190, 0.6)');
    inkText(world.hintUsed ? 'TRAIL SPENT' : 'INK TRAIL  (H)', hint.x + 14, hint.y + 17, { size: 12, weight: 700, color: usable ? PALETTE.ink : PALETTE.inkFaint });
    inkText(usable ? 'draws the way out: +10s' : 'once per floor', hint.x + 14, hint.y + 33, { size: 10, weight: 500, color: usable ? PALETTE.inkSoft : PALETTE.inkFaint });

    // Pause button, bottom right.
    const pause = layout.pause;
    const pauseHover = ui.mouse.inside && inRect(pause, ui.mouse);
    card(pause.x, pause.y, pause.w, pause.h, 8, pauseHover ? 'rgba(255, 244, 220, 0.98)' : 'rgba(250, 244, 230, 0.9)');
    inkText('II', pause.x + pause.w / 2, pause.y + pause.h / 2, { size: 14, weight: 700, align: 'center' });

    // A message from the maze, low and centred.
    if (world.message.text) {
      const alpha = clamp((world.message.until - now) / 400, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const metrics = 260;
      card(width / 2 - metrics / 2, height - 150, metrics, 34, 17, 'rgba(42, 36, 30, 0.88)');
      inkText(world.message.text, width / 2, height - 133, { size: 12, weight: 600, align: 'center', color: '#f6ecd8' });
      ctx.restore();
    }

    // Controls, bottom centre.
    inkText('WASD / ARROWS move   H trail   M map   ESC pause', width / 2, height - 24, { size: 10, weight: 500, align: 'center', color: PALETTE.inkSoft, alpha: 0.75 });
  }

  /** The pencil map: every seen tile, the trail, the seals and the gate - filling as the paper unfolds. */
  function drawMinimap(world, layout) {
    const rect = layout.minimap;
    card(rect.x, rect.y, rect.w, rect.h, 10);
    const percent = Math.round(mapPercent(world) * 100);
    inkText('MAP', rect.x + 12, rect.y + 16, { size: 11, weight: 700 });
    inkText(`${percent}%`, rect.x + rect.w - 12, rect.y + 16, { size: 11, weight: 700, align: 'right', color: PALETTE.gate });
    const maze = world.maze;
    const cell = Math.max(1, Math.min(5, Math.floor((rect.w - 24) / maze.w), Math.floor((rect.h - 44) / maze.h)));
    const ox = rect.x + 12;
    const oy = rect.y + 30;
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        const i = y * maze.w + x;
        if (!world.seen[i]) continue;
        ctx.fillStyle = maze.tiles[i] === 0 ? 'rgba(250, 244, 230, 0.9)' : 'rgba(74, 64, 54, 0.85)';
        ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
    for (const [key] of world.trail) {
      const x = key % maze.w;
      const y = Math.floor(key / maze.w);
      ctx.fillStyle = 'rgba(201, 143, 90, 0.55)';
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
    // The gate is always marked: the way out is worth finding even before it is seen.
    ctx.fillStyle = PALETTE.gate;
    const gx = ox + world.exit.x * cell + cell / 2;
    const gy = oy + world.exit.y * cell + cell / 2;
    ctx.beginPath();
    ctx.moveTo(gx, gy - cell * 0.7);
    ctx.lineTo(gx + cell * 0.7, gy);
    ctx.lineTo(gx, gy + cell * 0.7);
    ctx.lineTo(gx - cell * 0.7, gy);
    ctx.closePath();
    ctx.fill();
    for (const seal of world.seals) {
      if (seal.taken || !world.seen[seal.y * maze.w + seal.x]) continue;
      ctx.fillStyle = PALETTE.seal;
      ctx.beginPath();
      ctx.arc(ox + (seal.x + 0.5) * cell, oy + (seal.y + 0.5) * cell, Math.max(1.6, cell * 0.38), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const blot of world.blots) {
      if (!world.lit[blot.y * maze.w + blot.x]) continue;
      ctx.fillStyle = PALETTE.blot;
      ctx.beginPath();
      ctx.arc(ox + (blot.x + 0.5) * cell, oy + (blot.y + 0.5) * cell, Math.max(1.4, cell * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.arc(ox + (world.player.x + 0.5) * cell, oy + (world.player.y + 0.5) * cell, Math.max(2, cell * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }

  /** The big map: M opens the whole pencil map over the hedge, with its legend. */
  function drawBigMap(world) {
    ctx.fillStyle = 'rgba(30, 24, 18, 0.55)';
    ctx.fillRect(0, 0, width, height);
    const maze = world.maze;
    const cell = Math.max(6, Math.floor(Math.min((width * 0.7) / maze.w, (height * 0.62) / maze.h)));
    const w = maze.w * cell + 80;
    const h = maze.h * cell + 130;
    const x = (width - w) / 2;
    const y = (height - h) / 2;
    card(x, y, w, h, 14, 'rgba(248, 240, 224, 0.97)');
    inkText('THE CARTOGRAPHER\u2019S PAGE', x + w / 2, y + 30, { size: 16, weight: 700, align: 'center', family: 'Georgia, serif' });
    inkText(`${Math.round(mapPercent(world) * 100)}% unfolded   \u00b7   ${world.steps} steps   \u00b7   ${formatTime(world.elapsed)}`, x + w / 2, y + 50, { size: 11, align: 'center', color: PALETTE.inkSoft });
    const ox = x + 40;
    const oy = y + 70;
    for (let cy = 0; cy < maze.h; cy++) {
      for (let cx = 0; cx < maze.w; cx++) {
        const i = cy * maze.w + cx;
        if (!world.seen[i]) continue;
        ctx.fillStyle = maze.tiles[i] === 0 ? '#f6eeda' : '#4a4036';
        ctx.fillRect(ox + cx * cell, oy + cy * cell, cell, cell);
      }
    }
    for (const seal of world.seals) {
      if (seal.taken) continue;
      ctx.fillStyle = PALETTE.seal;
      ctx.beginPath();
      ctx.arc(ox + (seal.x + 0.5) * cell, oy + (seal.y + 0.5) * cell, cell * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.gate;
    ctx.beginPath();
    ctx.arc(ox + (world.exit.x + 0.5) * cell, oy + (world.exit.y + 0.5) * cell, cell * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.arc(ox + (world.player.x + 0.5) * cell, oy + (world.player.y + 0.5) * cell, cell * 0.5, 0, Math.PI * 2);
    ctx.fill();
    inkText('M or click the map to fold this page away', x + w / 2, y + h - 24, { size: 10, align: 'center', color: PALETTE.inkSoft });
  }

  // ---------------------------------------------------------------- screens

  function drawTitle(world, ui) {
    const now = ui.now;
    // A little hedge motif behind the title: a few pop-up blocks and a fox on top of one.
    const motif = [
      [0, 0], [1, 0], [3, 0], [4, 0], [6, 0], [7, 0],
      [0, 1], [2, 1], [4, 1], [5, 1], [7, 1],
      [1, 2], [2, 2], [4, 2], [6, 2], [7, 2],
    ];
    const size = 26;
    const ox = width / 2 - 4 * size;
    const oy = height * 0.64;
    for (const [gx, gy] of motif) {
      ctx.fillStyle = 'rgba(48, 36, 20, 0.16)';
      roundRect(ox + gx * size + 3, oy + gy * size + 4, size - 4, size - 4, 4);
      ctx.fill();
      ctx.fillStyle = '#4a4036';
      roundRect(ox + gx * size + 1, oy + gy * size + 1, size - 4, size - 4, 4);
      ctx.fill();
    }
    // The fox sits on the hedge's edge.
    const fx = ox + 4.6 * size;
    const fy = oy + 1.4 * size;
    ctx.save();
    ctx.translate(fx, fy + Math.sin(now * 0.003) * 3);
    ctx.scale(1.6, 1.6);
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.moveTo(-8, 6);
    ctx.lineTo(8, 8);
    ctx.lineTo(-2, -6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.foxLight;
    ctx.beginPath();
    ctx.moveTo(-2, -6);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fox;
    ctx.beginPath();
    ctx.moveTo(2, -6);
    ctx.lineTo(12, -4);
    ctx.lineTo(5, 1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.foxDark;
    ctx.beginPath();
    ctx.moveTo(4, -5);
    ctx.lineTo(6, -12);
    ctx.lineTo(8, -5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(9, -4);
    ctx.lineTo(12, -10);
    ctx.lineTo(12.5, -3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.arc(9.5, -3.6, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const titleY = height * 0.3;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.ink;
    ctx.font = '800 84px Georgia, "Times New Roman", serif';
    ctx.fillText('FOLDWICK', width / 2, titleY);
    ctx.fillStyle = PALETTE.gate;
    ctx.fillRect(width / 2 - 150, titleY + 44, 300, 3);
    ctx.restore();
    inkText('A PAPER MAZE FOR QUICK FOXES', width / 2, titleY + 66, { size: 13, weight: 600, align: 'center', color: PALETTE.inkSoft });
    inkText('Find every wax seal. Unfold the map. Beat the ink to the red gate.', width / 2, titleY + 92, { size: 12, align: 'center', color: PALETTE.inkSoft, family: 'Georgia, serif' });

    // The begin button.
    const bw = 260;
    const bh = 52;
    const bx = width / 2 - bw / 2;
    const by = height * 0.47;
    const hover = ui.mouse.inside && inRect({ x: bx, y: by, w: bw, h: bh }, ui.mouse);
    card(bx, by, bw, bh, 26, hover ? '#fff4dc' : '#faf0da');
    inkText('BEGIN  \u23ce', width / 2, by + bh / 2, { size: 17, weight: 700, align: 'center', family: 'Georgia, serif' });

    const lines = [
      'MOVE  WASD / arrow keys        MAP  M        INK TRAIL  H        PAUSE  ESC',
      '3 floors  \u00b7  timed and counted  \u00b7  the ink blots cost you 5 seconds each',
    ];
    lines.forEach((line, i) => inkText(line, width / 2, height * 0.56 + i * 20, { size: 10.5, align: 'center', color: PALETTE.inkSoft, alpha: 0.9 }));
    if (ui.best) {
      inkText(`YOUR BEST RUN  ${formatTime(ui.best.ms)}  \u00b7  ${ui.best.steps} steps`, width / 2, height - 40, { size: 12, weight: 700, align: 'center', color: PALETTE.gate });
    } else {
      inkText('NO RUN RECORDED YET', width / 2, height - 40, { size: 11, weight: 600, align: 'center', color: PALETTE.inkFaint });
    }
  }

  /** A sheet over the game with a card on it, for a cleared floor, the victory and the pause. */
  function drawOverlay(world, ui) {
    ctx.fillStyle = 'rgba(30, 24, 18, 0.5)';
    ctx.fillRect(0, 0, width, height);
    const cw = Math.min(520, width - 60);
    const ch = 280;
    const x = (width - cw) / 2;
    const y = (height - ch) / 2;
    card(x, y, cw, ch, 14, 'rgba(248, 240, 224, 0.97)');

    if (world.screen === SCREEN_PAUSED) {
      inkText('PAUSED', x + cw / 2, y + 96, { size: 34, weight: 800, align: 'center', family: 'Georgia, serif' });
      inkText('The hedge waits. Press ESC to go on.', x + cw / 2, y + 140, { size: 12, align: 'center', color: PALETTE.inkSoft });
      inkText('Press ESC', x + cw / 2, y + 200, { size: 14, weight: 700, align: 'center' });
      return;
    }

    if (world.screen === SCREEN_CLEAR) {
      const last = world.floor >= LEVELS.length - 1;
      inkText('FLOOR CLEAR', x + cw / 2, y + 62, { size: 30, weight: 800, align: 'center', family: 'Georgia, serif' });
      inkText(LEVELS[world.floor].name, x + cw / 2, y + 90, { size: 12, align: 'center', color: PALETTE.inkSoft, family: 'Georgia, serif' });
      inkText(formatTime(world.elapsed), x + cw / 2, y + 136, { size: 34, weight: 700, align: 'center' });
      inkText(`${world.steps} STEPS  \u00b7  ${world.sealsTaken} SEALS`, x + cw / 2, y + 166, { size: 12, weight: 600, align: 'center', color: PALETTE.inkSoft });
      inkText(last ? 'The last fold is behind you.' : 'The hedge folds again\u2026', x + cw / 2, y + 196, { size: 12, align: 'center', color: PALETTE.inkSoft, family: 'Georgia, serif' });
      inkText(last ? 'SEE YOUR RESULT  \u23ce' : 'NEXT FOLD  \u23ce', x + cw / 2, y + 236, { size: 16, weight: 700, align: 'center', family: 'Georgia, serif' });
      return;
    }

    // Victory.
    const rank = rankOf(world);
    inkText('YOU FOUND THE WAY OUT', x + cw / 2, y + 58, { size: 26, weight: 800, align: 'center', family: 'Georgia, serif' });
    inkText('Three folds, one fox, no ink on the tail.', x + cw / 2, y + 84, { size: 12, align: 'center', color: PALETTE.inkSoft, family: 'Georgia, serif' });
    // The rank as a wax stamp.
    const sx = x + cw - 74;
    const sy = y + 70;
    ctx.fillStyle = PALETTE.gate;
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.gateLight;
    ctx.beginPath();
    ctx.arc(sx - 6, sy - 6, 18, 0, Math.PI * 2);
    ctx.fill();
    inkText(rank, sx, sy + 1, { size: 30, weight: 800, align: 'center', color: '#fff0e0', family: 'Georgia, serif' });
    inkText(formatTime(world.elapsed), x + cw / 2, y + 132, { size: 36, weight: 700, align: 'center' });
    inkText(`${world.steps} STEPS  \u00b7  PAR ${formatTime(world.parMs)}`, x + cw / 2, y + 162, { size: 12, weight: 600, align: 'center', color: PALETTE.inkSoft });
    const best = !ui.best || world.elapsed < ui.best.ms;
    inkText(best ? 'A NEW BEST RUN' : `BEST  ${formatTime(ui.best.ms)}`, x + cw / 2, y + 190, { size: 13, weight: 700, align: 'center', color: PALETTE.gate });
    inkText('PLAY AGAIN  R', x + cw / 2, y + 236, { size: 16, weight: 700, align: 'center', family: 'Georgia, serif' });
  }

  // ---------------------------------------------------------------- frame

  function draw(world, ui) {
    resize();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawPaper();
    if (world.screen === SCREEN_TITLE) {
      drawTitle(world, ui);
      return;
    }
    const layout = hudLayout(width, height, world);
    const camera = cameraFor(world);
    const offset = shakeOffset(world, ui.now);
    ctx.save();
    ctx.translate(offset.x, offset.y);
    drawMaze(world, camera, ui.now);
    drawTrail(world, camera);
    drawHint(world, camera, ui.now);
    drawGate(world, camera, ui.now);
    for (const seal of world.seals) drawSeal(seal, camera, ui.now);
    for (const blot of world.blots) drawBlot(blot, camera, ui.now, world.lit[blot.y * world.maze.w + blot.x] === 1);
    drawFox(world, camera, ui.now);
    drawParticles(world, camera);
    ctx.restore();
    drawHud(world, ui, layout);
    if (!ui.mapOpen) drawMinimap(world, layout);
    else drawBigMap(world);
    if (world.screen === SCREEN_CLEAR || world.screen === SCREEN_VICTORY || world.screen === SCREEN_PAUSED) drawOverlay(world, ui);
    canvas.style.cursor = world.screen === SCREEN_PLAY && ui.mouse.inside && (inRect(layout.hint, ui.mouse) || inRect(layout.minimap, ui.mouse) || inRect(layout.pause, ui.mouse)) ? 'pointer' : 'default';
  }

  return { draw, layout: () => hudLayout(width, height, { maze: null }) };
}
