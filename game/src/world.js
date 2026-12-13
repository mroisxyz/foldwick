// The game's rules and state, with no drawing and no browser: the wisp, the maze it is lost in,
// relics, wax seals, fold portals, blot patrols, tools, the clock and the score. step() advances
// one fixed tick from a held direction; discrete presses call useFlare(), useBreach() or
// advance(). Events are queued for the shell to turn into sound and screen changes, so the
// world never knows about audio or canvases.

import { FLOORS, FLARE_SIGHT, FOLD_COOLDOWN, MOVE_TIME, SCORE, SENTINEL, SIGHT } from './config.js';
import { planFloor } from './floorPlan.js';
import { DIRS, cellIndex, cellOf, edgeKey, hasWall, inBounds, pathBetween, wallCount } from './maze.js';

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
  FOLD: 'fold',
  WAX: 'wax',
  GATE: 'gate',
  BLOT: 'blot',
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
    links: new Map(),
    blockedEdges: new Set(),
    gates: [],
    seals: [],
    folds: [],
    sentinels: [],
    mark: null,
    depth: null,
    queue: null,
    stamp: 0,
    explored: null,
    visited: null,
    revealAge: null,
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
    toolBonus: 0,
    grade: 'C',
    floorResults: [],
    trail: [],
    exitOpen: false,
    phase: 'play',
    message: '',
    messageT: 0,
    banner: '',
    bannerWhisper: '',
    bannerT: 0,
    flareT: 0,
    flareX: 0,
    flareY: 0,
    rings: [],
    particles: [],
    scars: [],
    shake: 0,
    hitStop: 0,
    dimT: 0,
    invuln: 0,
    foldCool: 0,
    foldT: 0,
    foldFrom: null,
    foldTo: null,
    climaxT: 0,
    climaxX: 0,
    climaxY: 0,
    climaxPath: [],
    guidePath: [],
    guideTimer: 0,
    waypoint: null,
    hints: [],
    events: [],
  };

  function pushEvent(name) {
    state.events.push(name);
  }

  function burst(x, y, color, count, spread = 1) {
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + state.steps * 0.61;
      const speed = (1.2 + (i % 5) * 0.42) * spread;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.55,
        life: 0.42 + (i % 4) * 0.11,
        max: 0.42 + (i % 4) * 0.11,
        color,
        size: 1.3 + (i % 3) * 0.8,
      });
    }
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
    if (!state.explored[start]) state.revealAge[start] = 0;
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
        if (!state.explored[next]) state.revealAge[next] = 0;
        state.explored[next] = 1;
        queue[tail] = next;
        tail += 1;
      }
    }
  }

  function loadFloor(index) {
    const spec = FLOORS[index];
    const plan = planFloor(state.seed, index);
    const maze = plan.maze;
    state.maze = maze;
    const size = maze.cols * maze.rows;
    state.mark = new Int32Array(size);
    state.depth = new Int16Array(size);
    state.queue = new Int32Array(size);
    state.stamp = 0;
    state.explored = new Uint8Array(size);
    state.visited = new Uint8Array(size);
    state.revealAge = new Float32Array(size).fill(-1);
    state.links = plan.links;
    state.folds = plan.folds;
    state.gates = plan.gates.map((gate) => ({ ...gate, open: false }));
    state.blockedEdges = new Set(state.gates.map((gate) => edgeKey(gate.a, gate.b)));
    state.seals = state.gates.map((gate, i) => ({
      c: gate.seal.c,
      r: gate.seal.r,
      gate: gate.id,
      taken: false,
      phase: i * 2.1,
    }));
    state.relics = plan.relics.map((cell, i) => ({ c: cell.c, r: cell.r, taken: false, phase: i * 1.7 }));
    state.pickups = plan.pickups.map((cell, i) => ({ c: cell.c, r: cell.r, kind: cell.kind, taken: false, phase: i * 2.1 }));
    state.sentinels = plan.sentinels.map((sentinel, i) => {
      const pos = sentinel.offset % sentinel.route.length;
      const at = Math.floor(pos);
      return {
        route: sentinel.route,
        pos,
        speed: sentinel.speed,
        cell: sentinel.route[at],
        from: sentinel.route[at],
        to: sentinel.route[(at + 1) % sentinel.route.length],
        frac: pos - at,
        phase: i * 1.3,
        hitFlash: 0,
      };
    });
    state.relicsTotal = spec.relics;
    state.relicsTaken = 0;
    state.flares = spec.flares;
    state.breaches = spec.breaches;
    state.floorSteps = 0;
    state.floorTime = 0;
    state.floorScore = 0;
    state.stepTax = 0;
    state.toolBonus = 0;
    state.exitOpen = false;
    state.waypoint = null;
    state.message = '';
    state.messageT = 0;
    state.banner = spec.name;
    state.bannerWhisper = spec.whisper;
    state.bannerT = 4.6;
    state.trail = [{ c: maze.start.c, r: maze.start.r }];
    state.rings = [];
    state.particles = [];
    state.scars = [];
    state.shake = 0;
    state.hitStop = 0;
    state.dimT = 0;
    state.invuln = 0;
    state.foldCool = 0;
    state.foldT = 0;
    state.climaxT = 0;
    state.climaxPath = [];
    state.guidePath = [];
    state.guideTimer = 0;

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
      lastC: start.c,
      lastR: start.r,
      move: 0,
      moving: false,
      facing: DIRS[1],
      bump: 0,
      bumpDir: DIRS[1],
      bob: 0,
    };
    state.visited[cellIndex(maze, start.c, start.r)] = 1;
    explore(start.c, start.r, SIGHT + 1);

    // The first floor teaches by pointing, once, at each thing it has: relic, breach, fold.
    state.hints = [];
    if (index === 0) {
      const relic = state.relics[0];
      if (relic) state.hints.push({ kind: 'relic', c: relic.c, r: relic.r, label: 'RELIC', done: false, phase: 0 });
      const fold = state.folds[0];
      if (fold) state.hints.push({ kind: 'fold', c: fold.a.c, r: fold.a.r, label: 'FOLD', done: false, phase: 1.7 });
      const goal = relic ?? maze.exit;
      const path = pathBetween(maze, start, goal, { links: state.links });
      for (const cell of path) {
        let dir = null;
        for (const d of DIRS) {
          if (!inBounds(maze, cell.c + d.dx, cell.r + d.dy)) continue;
          if (!hasWall(maze, cell.c, cell.r, d.bit)) continue;
          dir = d;
          break;
        }
        if (dir) {
          state.hints.push({ kind: 'breach', c: cell.c, r: cell.r, dx: dir.dx, dy: dir.dy, label: '[B]', done: false, phase: 3.2 });
          break;
        }
      }
    }
  }

  function startMove(dir) {
    const p = state.player;
    p.lastC = p.c;
    p.lastR = p.r;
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
    const index = p.r * state.maze.cols + p.c;
    const nc = p.c + dir.dx;
    const nr = p.r + dir.dy;

    // A torn margin folds when the wisp pushes at the edge of the page.
    if (!inBounds(state.maze, nc, nr) && state.links.has(index) && state.foldCool <= 0) {
      const to = state.links.get(index);
      const cell = cellOf(state.maze, to);
      state.foldFrom = { c: p.c, r: p.r };
      state.foldTo = { c: cell.c, r: cell.r };
      state.foldT = 0.6;
      state.foldCool = FOLD_COOLDOWN;
      p.c = cell.c;
      p.r = cell.r;
      p.x = cell.c + 0.5;
      p.y = cell.r + 0.5;
      p.lastC = cell.c;
      p.lastR = cell.r;
      state.steps += 1;
      state.floorSteps += 1;
      state.trail.push({ c: p.c, r: p.r });
      explore(p.c, p.r, SIGHT + 1);
      collect();
      pushEvent(EVENT.FOLD);
      for (const hint of state.hints) if (hint.kind === 'fold') hint.done = true;
      checkExit();
      return true;
    }

    const target = nr * state.maze.cols + nc;
    if (hasWall(state.maze, p.c, p.r, dir.bit) || state.blockedEdges.has(edgeKey(index, target))) {
      if (p.bump <= 0) {
        p.bump = 0.16;
        p.bumpDir = dir;
        if (state.blockedEdges.has(edgeKey(index, target))) {
          state.message = 'A wax gate. Find its seal.';
          state.messageT = 1.6;
          pushEvent(EVENT.GATE);
        } else {
          pushEvent(EVENT.BUMP);
        }
      }
      return false;
    }
    startMove(dir);
    return true;
  }

  function openGate(gate) {
    gate.open = true;
    state.blockedEdges.delete(edgeKey(gate.a, gate.b));
  }

  function collect() {
    const p = state.player;
    for (const seal of state.seals) {
      if (seal.taken || seal.c !== p.c || seal.r !== p.r) continue;
      seal.taken = true;
      const gate = state.gates.find((entry) => entry.id === seal.gate);
      if (gate) openGate(gate);
      state.message = 'The wax seal melts. A crimson gate opens.';
      state.messageT = 2.6;
      burst(p.x, p.y, '#e0574f', 14, 0.8);
      pushEvent(EVENT.WAX);
    }
    for (const relic of state.relics) {
      if (relic.taken || relic.c !== p.c || relic.r !== p.r) continue;
      relic.taken = true;
      state.relicsTaken += 1;
      for (const hint of state.hints) if (hint.kind === 'relic') hint.done = true;
      pushEvent(EVENT.RELIC);
      burst(p.x, p.y, '#ff8f70', 18, 1);
      if (state.relicsTaken >= state.relicsTotal) {
        state.exitOpen = true;
        state.climaxT = 3.6;
        state.climaxX = p.x;
        state.climaxY = p.y;
        state.climaxPath = pathBetween(state.maze, { c: p.c, r: p.r }, state.maze.exit, {
          links: state.links,
          blockedEdges: state.blockedEdges,
        });
        state.guidePath = state.climaxPath;
        state.guideTimer = 0.3;
        pushEvent(EVENT.OPEN);
        state.message = 'The door unseals. The margins point the way.';
        state.messageT = 3.4;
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
      burst(p.x, p.y, pickup.kind === PICKUP_FLARE ? '#7cc6ff' : '#ffb260', 10, 0.7);
      state.message = pickup.kind === PICKUP_FLARE ? 'Flare found.' : 'Breach charge found.';
      state.messageT = 1.8;
    }
  }

  function finishFloor() {
    const spec = FLOORS[state.floor];
    const timeBonus = Math.max(0, Math.round((spec.par - state.floorTime) * SCORE.perSecondPar));
    const stepTax = Math.min(state.floorSteps, 600) * SCORE.perStep;
    const toolBonus = state.flares * SCORE.perFlareLeft + state.breaches * SCORE.perBreachLeft;
    state.stepTax = stepTax;
    state.toolBonus = toolBonus;
    state.floorScore = Math.max(
      SCORE.minFloor,
      SCORE.floorBase + state.relicsTaken * SCORE.perRelic + timeBonus - stepTax + toolBonus,
    );
    state.score += state.floorScore;
    state.grade = gradeFor(state.floorScore, state.floor);
    state.floorResults.push({
      floor: state.floor,
      score: state.floorScore,
      grade: state.grade,
      time: state.floorTime,
      steps: state.floorSteps,
    });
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

  function blotHit(sentinel) {
    if (state.invuln > 0 || state.phase !== 'play') return;
    const p = state.player;
    state.invuln = SENTINEL.invulnerable;
    state.dimT = SENTINEL.dimTime;
    state.time += SENTINEL.timePenalty;
    state.floorTime += SENTINEL.timePenalty;
    state.shake = 0.32;
    state.message = `The blot takes ${SENTINEL.timePenalty} seconds.`;
    state.messageT = 2.4;
    burst(p.x, p.y, '#c23a63', 20, 1.1);
    pushEvent(EVENT.BLOT);
    const backC = p.lastC;
    const backR = p.lastR;
    if (backC !== p.c || backR !== p.r) {
      const back = DIRS.find((dir) => dir.dx === backC - p.c && dir.dy === backR - p.r);
      if (back && !hasWall(state.maze, p.c, p.r, back.bit)) {
        p.c = backC;
        p.r = backR;
        p.x = backC + 0.5;
        p.y = backR + 0.5;
        p.moving = false;
        p.move = 0;
      }
    }
    sentinel.hitFlash = 0.5;
  }

  function arrive() {
    const p = state.player;
    p.c = p.toC;
    p.r = p.toR;
    p.x = p.c + 0.5;
    p.y = p.r + 0.5;
    p.moving = false;
    p.move = 0;
    const index = cellIndex(state.maze, p.c, p.r);
    state.visited[index] = 1;
    state.trail.push({ c: p.c, r: p.r });

    explore(p.c, p.r, SIGHT + 1);
    collect();
    pushEvent(EVENT.MOVE);
    if (state.phase === 'play' && wallCount(state.maze, p.c, p.r) === 3 && !(p.c === state.maze.exit.c && p.r === state.maze.exit.r)) {
      pushEvent(EVENT.HOLLOW);
    }
    for (const sentinel of state.sentinels) {
      if (sentinel.cell === cellIndex(state.maze, p.c, p.r)) blotHit(sentinel);
    }
    checkExit();
  }

  function step(dt, intent) {
    const p = state.player;
    p.bob += dt;
    if (p.bump > 0) p.bump = Math.max(0, p.bump - dt);
    if (state.messageT > 0) state.messageT = Math.max(0, state.messageT - dt);
    if (state.flareT > 0) state.flareT = Math.max(0, state.flareT - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.bannerT > 0) state.bannerT = Math.max(0, state.bannerT - dt);
    if (state.dimT > 0) state.dimT = Math.max(0, state.dimT - dt);
    if (state.invuln > 0) state.invuln = Math.max(0, state.invuln - dt);
    if (state.foldCool > 0) state.foldCool = Math.max(0, state.foldCool - dt);
    if (state.foldT > 0) state.foldT = Math.max(0, state.foldT - dt);
    if (state.climaxT > 0) state.climaxT = Math.max(0, state.climaxT - dt);

    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const particle = state.particles[i];
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.9;
      particle.vy = particle.vy * 0.9 + 0.4 * dt;
      particle.life -= dt;
      if (particle.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.rings.length - 1; i >= 0; i -= 1) {
      state.rings[i].t += dt;
      if (state.rings[i].t > state.rings[i].max) state.rings.splice(i, 1);
    }
    if (state.revealAge) {
      for (let i = 0; i < state.revealAge.length; i += 1) {
        if (state.revealAge[i] >= 0 && state.revealAge[i] < 1) state.revealAge[i] = Math.min(1, state.revealAge[i] + dt * 2.4);
      }
    }

    if (state.phase !== 'play') return;
    if (state.hitStop > 0) {
      state.hitStop = Math.max(0, state.hitStop - dt);
      return;
    }
    state.time += dt;
    state.floorTime += dt;

    if (state.exitOpen) {
      state.guideTimer -= dt;
      if (state.guideTimer <= 0) {
        state.guidePath = pathBetween(state.maze, { c: p.c, r: p.r }, state.maze.exit, {
          links: state.links,
          blockedEdges: state.blockedEdges,
        });
        state.guideTimer = 0.3;
      }
    }

    for (const sentinel of state.sentinels) {
      sentinel.pos = (sentinel.pos + sentinel.speed * dt) % sentinel.route.length;
      const at = Math.floor(sentinel.pos);
      sentinel.from = sentinel.route[at];
      sentinel.to = sentinel.route[(at + 1) % sentinel.route.length];
      sentinel.frac = sentinel.pos - at;
      sentinel.cell = sentinel.from;
      if (sentinel.hitFlash > 0) sentinel.hitFlash = Math.max(0, sentinel.hitFlash - dt);
      if (sentinel.cell === cellIndex(state.maze, p.c, p.r)) blotHit(sentinel);
    }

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
    state.flareT = 0.9;
    state.flareX = state.player.x;
    state.flareY = state.player.y;
    state.rings.push({ x: state.player.x, y: state.player.y, t: 0, max: 1.1, color: '#ffd27a' });
    state.message = 'Flare: the chart unfolds.';
    state.messageT = 1.8;
    pushEvent(EVENT.FLARE);
    return true;
  }

  function useBreach() {
    if (state.phase !== 'play' || state.breaches <= 0) return false;
    const p = state.player;
    const dir = p.facing;
    if (!hasWall(state.maze, p.c, p.r, dir.bit)) {
      state.message = 'No wall that way.';
      state.messageT = 1.4;
      return false;
    }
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
    state.scars.push({ c: p.c, r: p.r, dx: dir.dx, dy: dir.dy, age: 0 });
    state.shake = 0.3;
    state.hitStop = 0.045;
    burst(p.x + dir.dx * 0.5, p.y + dir.dy * 0.5, '#e8c27a', 22, 1.15);
    burst(p.x + dir.dx * 0.5, p.y + dir.dy * 0.5, '#8798b8', 10, 0.8);
    explore(p.c, p.r, SIGHT + 2);
    state.message = 'Breach! A new way opens.';
    state.messageT = 1.8;
    pushEvent(EVENT.BREACH);
    for (const hint of state.hints) if (hint.kind === 'breach') hint.done = true;
    return true;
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

  /** Jump straight to a floor, for a deterministic screenshot scene. Resets that floor's state. */
  function enterFloor(index) {
    if (!Number.isInteger(index) || index < 0 || index >= FLOORS.length) return false;
    state.floor = index;
    loadFloor(index);
    state.phase = 'play';
    return true;
  }

  /** Pin or clear a waypoint; returns 'set', 'clear' or null when nothing changed. */
  function setWaypoint(c, r) {
    if (!inBounds(state.maze, c, r)) return null;
    if (state.waypoint && state.waypoint.c === c && state.waypoint.r === r) {
      state.waypoint = null;
      return 'clear';
    }
    state.waypoint = { c, r };
    return 'set';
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
  return { state, step, useFlare, useBreach, advance, enterFloor, setWaypoint, drainEvents, exploredCount };
}
