// The game's rules and state, with no drawing and no browser: the wisp, the maze it is lost in,
// relics, tools, the clock and the score. step() advances one fixed tick from a held direction;
// discrete presses call useFlare(), useBreach() or advance(). Events are queued for the shell to
// turn into sound and screen changes, so the world never knows about audio or canvases.

import { FLOORS, FLARE_SIGHT, MOVE_TIME, SCORE, SIGHT } from './config.js';
import { createRandom, seedFor } from './random.js';
import { DIRS, cellIndex, createMaze, hasWall, inBounds, wallCount } from './maze.js';

export const EVENT = {
  MOVE: 'move',
  BUMP: 'bump',
  RELIC: 'relic',
  PICKUP: 'pickup',
  FLARE: 'flare',
  BREACH: 'breach',
  SEALED: 'sealed',
  OPEN: 'open',
  CLEAR: 'clear',
  WIN: 'win',
  HOLLOW: 'hollow',
};

export const PICKUP_FLARE = 'flare';
export const PICKUP_BREACH = 'breach';

function dirByVector(x, y) {
  for (const dir of DIRS) if (dir.dx === x && dir.dy === y) return dir;
  return null;
}

/** The letter grade for a floor, from how much of the floor's possible score was kept. */
export function gradeFor(score, floor) {
  const spec = FLOORS[floor];
  const best = SCORE.floorBase + spec.relics * SCORE.perRelic + spec.par * SCORE.perSecondPar;
  const ratio = score / best;
  if (ratio >= 0.86) return 'S';
  if (ratio >= 0.7) return 'A';
  if (ratio >= 0.5) return 'B';
  return 'C';
}

export function createWorld(seed) {
  const state = {
    seed,
    floor: 0,
    maze: null,
    mark: null,
    depth: null,
    queue: null,
    stamp: 0,
    explored: null,
    visited: null,
    player: null,
    relics: [],
    pickups: [],
    relicsTotal: 0,
    relicsTaken: 0,
    flares: 0,
    breaches: 0,
    steps: 0,
    floorSteps: 0,
    time: 0,
    floorTime: 0,
    score: 0,
    floorScore: 0,
    stepTax: 0,
    grade: 'C',
    trail: [],
    exitOpen: false,
    phase: 'play',
    message: '',
    messageT: 0,
    flareT: 0,
    flareX: 0,
    flareY: 0,
    waypoint: null,
    events: [],
  };

  function pushEvent(name) {
    state.events.push(name);
  }

  function explore(c, r, radius) {
    const maze = state.maze;
    const stamp = (state.stamp += 1);
    const mark = state.mark;
    const depth = state.depth;
    const queue = state.queue;
    let head = 0;
    let tail = 0;
    const start = cellIndex(maze, c, r);
    mark[start] = stamp;
    depth[start] = 0;
    queue[tail] = start;
    tail += 1;
    state.explored[start] = 1;
    while (head < tail) {
      const index = queue[head];
      head += 1;
      if (depth[index] >= radius) continue;
      const cc = index % maze.cols;
      const cr = (index - cc) / maze.cols;
      for (const dir of DIRS) {
        if (hasWall(maze, cc, cr, dir.bit)) continue;
        const nc = cc + dir.dx;
        const nr = cr + dir.dy;
        if (!inBounds(maze, nc, nr)) continue;
        const next = nr * maze.cols + nc;
        if (mark[next] === stamp) continue;
        mark[next] = stamp;
        depth[next] = depth[index] + 1;
        state.explored[next] = 1;
        queue[tail] = next;
        tail += 1;
      }
    }
  }

  function spotFrom(pool, used, fallback) {
    while (pool.length > 0) {
      const cell = pool.shift();
      const key = cell.r * state.maze.cols + cell.c;
      if (used.has(key)) continue;
      used.add(key);
      return cell;
    }
    for (const cell of fallback) {
      const key = cell.r * state.maze.cols + cell.c;
      if (used.has(key)) continue;
      used.add(key);
      return cell;
    }
    return null;
  }

  function loadFloor(index) {
    const spec = FLOORS[index];
    const maze = createMaze(spec.cols, spec.rows, createRandom(seedFor(state.seed, 101 + index)), spec.loops);
    state.maze = maze;
    const size = maze.cols * maze.rows;
    state.mark = new Int32Array(size);
    state.depth = new Int16Array(size);
    state.queue = new Int32Array(size);
    state.stamp = 0;
    state.explored = new Uint8Array(size);
    state.visited = new Uint8Array(size);
    state.relics = [];
    state.pickups = [];
    state.relicsTotal = spec.relics;
    state.relicsTaken = 0;
    state.flares = spec.flares;
    state.breaches = spec.breaches;
    state.floorSteps = 0;
    state.floorTime = 0;
    state.floorScore = 0;
    state.exitOpen = false;
    state.waypoint = null;
    state.message = '';
    state.messageT = 0;
    state.trail = [{ c: maze.start.c, r: maze.start.r }];

    const fallback = [];
    for (let r = 0; r < maze.rows; r += 1) {
      for (let c = 0; c < maze.cols; c += 1) {
        if (c === maze.start.c && r === maze.start.r) continue;
        if (c === maze.exit.c && r === maze.exit.r) continue;
        fallback.push({ c, r, dist: maze.dist[r * maze.cols + c] });
      }
    }
    fallback.sort((a, b) => b.dist - a.dist);
    const used = new Set();
    used.add(maze.start.r * maze.cols + maze.start.c);
    used.add(maze.exit.r * maze.cols + maze.exit.c);
    const pool = maze.pockets.slice();
    for (let i = 0; i < spec.relics; i += 1) {
      const spot = spotFrom(pool, used, fallback);
      if (spot) state.relics.push({ c: spot.c, r: spot.r, taken: false, phase: i * 1.7 });
    }
    const flareDrops = 1;
    const breachDrops = index >= 1 ? 1 : 0;
    for (let i = 0; i < flareDrops; i += 1) {
      const spot = spotFrom(pool, used, fallback);
      if (spot) state.pickups.push({ c: spot.c, r: spot.r, kind: PICKUP_FLARE, taken: false, phase: i * 2.1 });
    }
    for (let i = 0; i < breachDrops; i += 1) {
      const spot = spotFrom(pool, used, fallback);
      if (spot) state.pickups.push({ c: spot.c, r: spot.r, kind: PICKUP_BREACH, taken: false, phase: i * 2.1 + 1 });
    }

    const start = maze.start;
    state.player = {
      c: start.c,
      r: start.r,
      x: start.c + 0.5,
      y: start.r + 0.5,
      fromC: start.c,
      fromR: start.r,
      toC: start.c,
      toR: start.r,
      move: 0,
      moving: false,
      facing: DIRS[1],
      bump: 0,
      bumpDir: DIRS[1],
      bob: 0,
    };
    state.visited[cellIndex(maze, start.c, start.r)] = 1;
    explore(start.c, start.r, SIGHT + 1);
  }

  function startMove(dir) {
    const p = state.player;
    p.fromC = p.c;
    p.fromR = p.r;
    p.toC = p.c + dir.dx;
    p.toR = p.r + dir.dy;
    p.move = 0;
    p.moving = true;
    state.steps += 1;
    state.floorSteps += 1;
  }

  function tryMove(dx, dy) {
    if (state.phase !== 'play') return false;
    const dir = dirByVector(dx, dy);
    if (dir === null) return false;
    const p = state.player;
    p.facing = dir;
    if (hasWall(state.maze, p.c, p.r, dir.bit)) {
      if (p.bump <= 0) {
        p.bump = 0.16;
        p.bumpDir = dir;
        pushEvent(EVENT.BUMP);
      }
      return false;
    }
    startMove(dir);
    return true;
  }

  function collect() {
    const p = state.player;
    for (const relic of state.relics) {
      if (relic.taken || relic.c !== p.c || relic.r !== p.r) continue;
      relic.taken = true;
      state.relicsTaken += 1;
      pushEvent(EVENT.RELIC);
      if (state.relicsTaken >= state.relicsTotal) {
        state.exitOpen = true;
        pushEvent(EVENT.OPEN);
        state.message = 'The door unseals. Find the way out.';
        state.messageT = 3;
      } else {
        const left = state.relicsTotal - state.relicsTaken;
        state.message = `${left} relic${left === 1 ? '' : 's'} still seal the door.`;
        state.messageT = 2.4;
      }
    }
    for (const pickup of state.pickups) {
      if (pickup.taken || pickup.c !== p.c || pickup.r !== p.r) continue;
      pickup.taken = true;
      if (pickup.kind === PICKUP_FLARE) state.flares += 1;
      else state.breaches += 1;
      pushEvent(EVENT.PICKUP);
      state.message = pickup.kind === PICKUP_FLARE ? 'Flare found.' : 'Breach charge found.';
      state.messageT = 1.8;
    }
  }

  function finishFloor() {
    const spec = FLOORS[state.floor];
    const timeBonus = Math.max(0, Math.round((spec.par - state.floorTime) * SCORE.perSecondPar));
    const stepTax = Math.min(state.floorSteps, 600) * SCORE.perStep;
    state.stepTax = stepTax;
    state.floorScore = Math.max(SCORE.minFloor, SCORE.floorBase + state.relicsTaken * SCORE.perRelic + timeBonus - stepTax);
    state.score += state.floorScore;
    state.grade = gradeFor(state.floorScore, state.floor);
    state.phase = 'clear';
    pushEvent(EVENT.CLEAR);
  }

  function checkExit() {
    const p = state.player;
    const maze = state.maze;
    if (p.c !== maze.exit.c || p.r !== maze.exit.r) return;
    if (state.exitOpen) finishFloor();
    else {
      const left = state.relicsTotal - state.relicsTaken;
      state.message = `${left} more relic${left === 1 ? '' : 's'} to unseal the door.`;
      state.messageT = 2.4;
      pushEvent(EVENT.SEALED);
    }
  }

  function arrive() {
    const p = state.player;
    p.c = p.toC;
    p.r = p.toR;
    p.x = p.c + 0.5;
    p.y = p.r + 0.5;
    p.moving = false;
    p.move = 0;
    state.visited[cellIndex(state.maze, p.c, p.r)] = 1;
    state.trail.push({ c: p.c, r: p.r });
    explore(p.c, p.r, SIGHT + 1);
    collect();
    pushEvent(EVENT.MOVE);
    if (state.phase === 'play' && wallCount(state.maze, p.c, p.r) === 3 && !(p.c === state.maze.exit.c && p.r === state.maze.exit.r)) {
      pushEvent(EVENT.HOLLOW);
    }
    checkExit();
  }

  function step(dt, intent) {
    const p = state.player;
    p.bob += dt;
    if (p.bump > 0) p.bump = Math.max(0, p.bump - dt);
    if (state.messageT > 0) state.messageT = Math.max(0, state.messageT - dt);
    if (state.flareT > 0) state.flareT = Math.max(0, state.flareT - dt);
    if (state.phase !== 'play') return;
    state.time += dt;
    state.floorTime += dt;
    if (p.moving) {
      p.move += dt / MOVE_TIME;
      if (p.move >= 1) {
        arrive();
        if (state.phase === 'play' && intent) tryMove(intent.x, intent.y);
      } else {
        const t = p.move * p.move * (3 - 2 * p.move);
        p.x = p.fromC + 0.5 + (p.toC - p.fromC) * t;
        p.y = p.fromR + 0.5 + (p.toR - p.fromR) * t;
      }
    } else if (intent) {
      tryMove(intent.x, intent.y);
    }
  }

  function useFlare() {
    if (state.phase !== 'play' || state.flares <= 0) return false;
    state.flares -= 1;
    explore(state.player.c, state.player.r, FLARE_SIGHT);
    state.flareT = 0.8;
    state.flareX = state.player.x;
    state.flareY = state.player.y;
    state.message = 'Flare: the chart unfolds.';
    state.messageT = 1.8;
    pushEvent(EVENT.FLARE);
    return true;
  }

  function useBreach() {
    if (state.phase !== 'play' || state.breaches <= 0) return false;
    const p = state.player;
    const dir = p.facing;
    if (hasWall(state.maze, p.c, p.r, dir.bit)) {
      const nc = p.c + dir.dx;
      const nr = p.r + dir.dy;
      if (!inBounds(state.maze, nc, nr)) {
        state.message = 'Nothing but the edge of the maze.';
        state.messageT = 1.6;
        return false;
      }
      state.maze.walls[p.r * state.maze.cols + p.c] &= ~dir.bit;
      state.maze.walls[nr * state.maze.cols + nc] &= ~dir.opposite;
      state.breaches -= 1;
      explore(p.c, p.r, SIGHT + 2);
      state.message = 'Breach! A new way opens.';
      state.messageT = 1.8;
      pushEvent(EVENT.BREACH);
      return true;
    }
    state.message = 'No wall that way.';
    state.messageT = 1.4;
    return false;
  }

  function advance() {
    if (state.phase !== 'clear') return;
    if (state.floor + 1 >= FLOORS.length) {
      state.phase = 'win';
      pushEvent(EVENT.WIN);
      return;
    }
    state.floor += 1;
    loadFloor(state.floor);
    state.phase = 'play';
  }

  function setWaypoint(c, r) {
    if (!inBounds(state.maze, c, r)) return;
    if (state.waypoint && state.waypoint.c === c && state.waypoint.r === r) state.waypoint = null;
    else state.waypoint = { c, r };
  }

  function drainEvents() {
    const events = state.events;
    state.events = [];
    return events;
  }

  function exploredCount() {
    let count = 0;
    for (let i = 0; i < state.explored.length; i += 1) count += state.explored[i];
    return count;
  }

  loadFloor(0);
  return { state, step, useFlare, useBreach, advance, setWaypoint, drainEvents, exploredCount };
}
