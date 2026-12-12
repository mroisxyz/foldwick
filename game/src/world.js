// The world: what the run is made of and how it advances. A floor is a pop-up hedge maze with
// wax seals to find and a red gate to open; ink blots patrol it. The fox moves tile by tile,
// the paper unfolds around it, the run is timed from its first step and every tile it crosses
// is counted. The module keeps the state and returns events ('step', 'seal', 'hit', ...) that
// the shell turns into sound and particles.

import {
  HINT_COST_MS, HINT_SHOW_MS, HITSTOP_MS, HIT_COST_MS, INVULN_MS, LEVELS, REVEAL_RADIUS, STEP_MS,
} from './config.js';
import { createMaze, distancesFrom, farthestTile, isOpen, shortestPath, STEPS } from './maze.js';

/** The screens the run moves between. */
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_CLEAR = 'clear';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_PAUSED = 'paused';

/** The step named by each direction, for input and for the fox's facing. */
export const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * A fresh world on the title screen: nothing loaded yet, no run started, effects empty. The
 * whole run is driven by this object; the renderer only reads it.
 */
export function createWorld(random) {
  return {
    random,
    screen: SCREEN_TITLE,
    pausedFrom: null,
    floor: -1,
    maze: null,
    exit: null,
    player: null,
    seals: [],
    sealsTaken: 0,
    blots: [],
    seen: null,
    lit: null,
    trail: new Map(),
    startedAt: 0,
    elapsed: 0,
    penalty: 0,
    steps: 0,
    parMs: 0,
    hint: { path: [], until: 0 },
    hintUsed: false,
    hintAvailable: false,
    exitOpen: false,
    particles: [],
    shake: 0,
    freezeUntil: 0,
    invulnUntil: 0,
    message: { text: '', until: 0 },
    events: [],
    floorStats: [],
    runBest: null,
  };
}

/** Load one floor by index: carve its hedge, hide its gate, scatter seals and blots, reveal the start. */
export function loadFloor(world, index) {
  const level = LEVELS[Math.min(index, LEVELS.length - 1)];
  const maze = createMaze(level.cols, level.rows, world.random);
  const start = { x: 1, y: 1 };
  const exit = farthestTile(maze, start);
  const dist = distancesFrom(maze, start);
  const open = [];
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      if (isOpen(maze, x, y)) open.push({ x, y, d: dist[y * maze.w + x] });
    }
  }
  const far = open.filter((t) => t.d > 6 && !(t.x === exit.x && t.y === exit.y));
  const shuffled = [...far].sort(() => world.random() - 0.5);

  const seals = [];
  for (const tile of shuffled) {
    if (seals.length >= level.seals) break;
    if (seals.some((s) => Math.hypot(s.x - tile.x, s.y - tile.y) < 4)) continue;
    seals.push({ x: tile.x, y: tile.y, taken: false, bob: world.random() * Math.PI * 2 });
  }

  const blots = [];
  const blotCandidates = shuffled.filter((t) => t.d > 10 && !seals.some((s) => s.x === t.x && s.y === t.y));
  for (const tile of blotCandidates) {
    if (blots.length >= level.blots) break;
    if (blots.some((b) => Math.hypot(b.x - tile.x, b.y - tile.y) < 5)) continue;
    blots.push({
      x: tile.x,
      y: tile.y,
      px: tile.x,
      py: tile.y,
      fromX: tile.x,
      fromY: tile.y,
      moving: false,
      moveT: 0,
      stepMs: level.blotStepMs,
      wobble: world.random() * Math.PI * 2,
      facing: { x: 0, y: 1 },
    });
  }

  world.floor = index;
  world.maze = maze;
  world.exit = exit;
  world.seals = seals;
  world.sealsTaken = 0;
  world.blots = blots;
  world.seen = new Uint8Array(maze.w * maze.h);
  world.lit = new Uint8Array(maze.w * maze.h);
  world.trail = new Map();
  world.hint = { path: [], until: 0 };
  world.hintUsed = false;
  world.hintAvailable = level.hint;
  world.exitOpen = false;
  world.invulnUntil = 0;
  world.player = {
    x: start.x, y: start.y, px: start.x, py: start.y,
    fromX: start.x, fromY: start.y,
    facing: { x: 1, y: 0 }, moving: false, moveT: 0,
  };
  world.parMs += open.length * 260 + level.seals * 2500 + level.blots * 1500;
  revealAround(world);
  world.trail.set(start.y * maze.w + start.x, world.elapsed);
}

/** Start a run from the title: the clock starts now, and the first floor loads. */
export function startRun(world, now) {
  world.startedAt = now;
  world.elapsed = 0;
  world.penalty = 0;
  world.steps = 0;
  world.parMs = 0;
  world.floorStats = [];
  world.shake = 0;
  world.freezeUntil = 0;
  world.message = { text: '', until: 0 };
  world.screen = SCREEN_PLAY;
  loadFloor(world, 0);
}

/** Move on after a cleared floor: the next one loads, or the run is won on the last. */
export function advanceFloor(world, now) {
  if (world.floor >= LEVELS.length - 1) {
    world.screen = SCREEN_VICTORY;
    return;
  }
  loadFloor(world, world.floor + 1);
  world.screen = SCREEN_PLAY;
  world.message = { text: LEVELS[world.floor].name, until: now + 2200 };
}

/** The run's clock: the wall time since the first floor plus every penalty, in milliseconds. */
export function runTime(world, now) {
  return world.screen === SCREEN_TITLE ? 0 : Math.max(0, now - world.startedAt + world.penalty);
}

/** How much of the hedge's map is drawn: the share of open tiles the fox has seen, 0 to 1. */
export function mapPercent(world) {
  if (!world.maze) return 0;
  let seen = 0;
  let open = 0;
  for (let i = 0; i < world.maze.tiles.length; i++) {
    if (world.maze.tiles[i] !== 0) continue;
    open++;
    if (world.seen[i]) seen++;
  }
  return open === 0 ? 0 : seen / open;
}

/** Unfold the paper around the fox: every floor tile within the reveal radius, and the hedges beside them. */
export function revealAround(world) {
  const { maze, player, seen, lit } = world;
  lit.fill(0);
  const start = player.y * maze.w + player.x;
  const depth = new Int16Array(maze.w * maze.h).fill(-1);
  const queue = [start];
  depth[start] = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const d = depth[at];
    seen[at] = 1;
    lit[at] = 1;
    const x = at % maze.w;
    const y = Math.floor(at / maze.w);
    for (const step of STEPS) {
      const nx = x + step.x;
      const ny = y + step.y;
      if (nx < 0 || ny < 0 || nx >= maze.w || ny >= maze.h) continue;
      const i = ny * maze.w + nx;
      if (maze.tiles[i] !== 0) {
        seen[i] = 1; // the hedge beside a seen path is seen too, so walls read on the map
        continue;
      }
      if (depth[i] !== -1 || d + 1 > REVEAL_RADIUS) continue;
      depth[i] = d + 1;
      queue.push(i);
    }
  }
}

/** Try to step the fox one tile: refuses while a step is under way or the way is a hedge. */
export function tryStep(world, directionName) {
  const dir = DIRECTIONS[directionName];
  const p = world.player;
  if (!dir || !p || p.moving || world.screen !== SCREEN_PLAY) return false;
  const nx = p.x + dir.x;
  const ny = p.y + dir.y;
  p.facing = dir;
  if (!isOpen(world.maze, nx, ny)) {
    world.events.push('bump');
    return false;
  }
  p.fromX = p.x;
  p.fromY = p.y;
  p.x = nx;
  p.y = ny;
  p.moving = true;
  p.moveT = 0;
  return true;
}

/** The shortest ink trail from the fox to the gate, for a moment, for a price on the clock. */
export function askHint(world, now) {
  if (!world.hintAvailable || world.hintUsed || world.screen !== SCREEN_PLAY) return false;
  const path = shortestPath(world.maze, world.player, world.exit);
  if (path.length === 0) return false;
  world.hintUsed = true;
  world.hint = { path, until: now + HINT_SHOW_MS };
  world.penalty += HINT_COST_MS;
  world.events.push('hint');
  world.message = { text: `Ink trail drawn: +${HINT_COST_MS / 1000}s on the clock`, until: now + 2400 };
  return true;
}

/** Pause or resume the run, keeping the screen it was on. */
export function togglePause(world) {
  if (world.screen === SCREEN_PLAY) {
    world.pausedFrom = SCREEN_PLAY;
    world.screen = SCREEN_PAUSED;
  } else if (world.screen === SCREEN_PAUSED) {
    world.screen = world.pausedFrom ?? SCREEN_PLAY;
    world.pausedFrom = null;
  }
}

/**
 * Advance the world by dt milliseconds of real time (now is the same clock, for the run's
 * elapsed time). Moves the fox and the blots, resolves pickups, the gate and hits, and decays
 * the shake. Events collect in world.events for the shell to drain.
 */
export function updateWorld(world, dt, now) {
  if (world.screen !== SCREEN_PLAY) {
    decayShake(world, dt);
    updateParticles(world, dt);
    return;
  }
  world.elapsed = runTime(world, now);

  if (now < world.freezeUntil) {
    // Hit-stop: the world holds still while the shake settles, so a hit lands with weight.
    decayShake(world, dt);
    return;
  }

  updateFox(world, dt, now);
  if (world.screen !== SCREEN_PLAY) {
    // The fox just reached the gate: the floor is done, nothing may hit it after the clear.
    updateParticles(world, dt);
    decayShake(world, dt);
    return;
  }
  updateBlots(world, dt, now);
  collide(world, now);
  updateParticles(world, dt);
  decayShake(world, dt);
  if (world.hint.until !== 0 && now > world.hint.until) world.hint = { path: [], until: 0 };
  if (world.message.until !== 0 && now > world.message.until) world.message = { text: '', until: 0 };
}

/** Move the fox's smooth position through its step, and land it at the end. */
function updateFox(world, dt, now) {
  const p = world.player;
  if (!p.moving) {
    p.px = p.x;
    p.py = p.y;
    return;
  }
  p.moveT += dt;
  const t = Math.min(1, p.moveT / STEP_MS);
  const ease = t * (2 - t); // quick off the mark, soft at the landing
  p.px = p.fromX + (p.x - p.fromX) * ease;
  p.py = p.fromY + (p.y - p.fromY) * ease;
  if (t < 1) return;
  p.moving = false;
  p.moveT = 0;
  p.px = p.x;
  p.py = p.y;
  world.steps += 1;
  world.trail.set(p.y * world.maze.w + p.x, world.elapsed);
  world.events.push('step');
  revealAround(world);
  bonk(world, now);
}

/** Check what the fox landed on: a wax seal, the red gate (open or sealed), or nothing. */
function bonk(world, now) {
  const p = world.player;
  for (const seal of world.seals) {
    if (seal.taken || seal.x !== p.x || seal.y !== p.y) continue;
    seal.taken = true;
    world.sealsTaken += 1;
    world.events.push('seal');
    burst(world, p.x + 0.5, p.y + 0.5, 'confetti', 14);
    if (world.sealsTaken === world.seals.length) {
      world.exitOpen = true;
      world.events.push('gateOpen');
      world.message = { text: 'The red gate swings open!', until: now + 2400 };
    }
  }
  if (p.x === world.exit.x && p.y === world.exit.y) {
    if (!world.exitOpen) {
      world.events.push('locked');
      world.message = { text: 'Sealed shut - gather every wax seal first', until: now + 2000 };
      return;
    }
    world.events.push('clear');
    world.floorStats.push({ floor: world.floor, time: world.elapsed, steps: world.steps });
    world.screen = SCREEN_CLEAR;
    burst(world, p.x + 0.5, p.y + 0.5, 'confetti', 40);
    world.shake = Math.min(1, world.shake + 0.5);
  }
}

/** Walk each blot one tile at a time, wandering the open corridors and never doubling back. */
function updateBlots(world, dt, now) {
  for (const blot of world.blots) {
    if (!blot.moving) {
      const options = STEPS.filter((s) => isOpen(world.maze, blot.x + s.x, blot.y + s.y));
      if (options.length === 0) continue;
      const notBack = options.filter((s) => !(s.x === -blot.facing.x && s.y === -blot.facing.y));
      const pool = notBack.length > 0 ? notBack : options;
      const pick = pool[Math.floor(world.random() * pool.length)];
      blot.fromX = blot.x;
      blot.fromY = blot.y;
      blot.x += pick.x;
      blot.y += pick.y;
      blot.facing = pick;
      blot.moving = true;
      blot.moveT = 0;
    }
    blot.moveT += dt;
    const t = Math.min(1, blot.moveT / blot.stepMs);
    const ease = t * (2 - t);
    blot.px = blot.fromX + (blot.x - blot.fromX) * ease;
    blot.py = blot.fromY + (blot.y - blot.fromY) * ease;
    if (t >= 1) {
      blot.moving = false;
      blot.moveT = 0;
      blot.px = blot.x;
      blot.py = blot.y;
    }
  }
}

/** A blot on the fox's tile costs time, shoves it back and shakes the paper. */
function collide(world, now) {
  if (now < world.invulnUntil) return;
  const p = world.player;
  for (const blot of world.blots) {
    const same = blot.x === p.x && blot.y === p.y;
    const crossing = blot.moving && p.moving && blot.x === p.fromX && blot.y === p.fromY && blot.fromX === p.x && blot.fromY === p.y;
    if (!same && !crossing) continue;
    world.penalty += HIT_COST_MS;
    world.invulnUntil = now + INVULN_MS;
    world.freezeUntil = now + HITSTOP_MS;
    world.shake = Math.min(1, world.shake + 0.9);
    p.moving = false;
    p.moveT = 0;
    p.x = p.fromX;
    p.y = p.fromY;
    p.px = p.x;
    p.py = p.y;
    world.events.push('hit');
    burst(world, p.x + 0.5, p.y + 0.5, 'ink', 16);
    world.message = { text: `An ink blot! +${HIT_COST_MS / 1000}s`, until: now + 1800 };
    return;
  }
}

/** One burst of paper confetti or ink splats at a tile. */
function burst(world, x, y, kind, count) {
  for (let i = 0; i < count; i++) {
    const angle = world.random() * Math.PI * 2;
    const speed = 0.6 + world.random() * 2.2;
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.9,
      life: 0,
      maxLife: 0.5 + world.random() * 0.5,
      size: 2 + world.random() * 4,
      rot: world.random() * Math.PI,
      spin: (world.random() - 0.5) * 10,
      kind,
      tone: world.random(),
    });
  }
}

/** Drift and fade the confetti and ink; gravity pulls them down. */
function updateParticles(world, dt) {
  const seconds = dt / 1000;
  for (const part of world.particles) {
    part.life += seconds;
    part.x += part.vx * seconds;
    part.y += part.vy * seconds;
    part.vy += 3.2 * seconds;
    part.vx *= 0.98;
    part.rot += part.spin * seconds;
  }
  world.particles = world.particles.filter((part) => part.life < part.maxLife);
}

/** Let the shake settle: trauma squared makes small knocks barely move and big ones punch. */
function decayShake(world, dt) {
  world.shake = Math.max(0, world.shake - (dt / 1000) * 1.6);
}

/** Drain the events pushed since the last call (the shell maps them to sound). */
export function takeEvents(world) {
  const events = world.events;
  world.events = [];
  return events;
}

/** The offset the world layer is drawn at this frame, from the trauma: up to about 10 px. */
export function shakeOffset(world, time) {
  const amount = world.shake * world.shake * 12;
  if (amount < 0.1) return { x: 0, y: 0 };
  const n1 = Math.sin(time * 0.047) * Math.cos(time * 0.031);
  const n2 = Math.sin(time * 0.041 + 2) * Math.cos(time * 0.053);
  return { x: n1 * amount, y: n2 * amount };
}
