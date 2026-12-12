// The deterministic scenes behind ?shot=... Each one enters its floor from the seed, then plays
// the real rules forward with a small autopilot (nearest reachable relic, then a wax seal, then
// the exit), so a screenshot is an honest frame of a run and the same seed always stages the
// same frame. Special scenes walk to a fold and push through it, break a wall and face the
// next, or bloom a flare mid-animation.

import { STEP } from './config.js';
import { DIRS, hasWall, inBounds, pathBetween } from './maze.js';

const FLOOR_FOR = { run: 1, door: 2, deep: 3, folio: 4, grand: 4, clear: 1 };

function effectiveCell(state) {
  const p = state.player;
  return p.moving ? { c: p.toC, r: p.toR } : { c: p.c, r: p.r };
}

function extras(state, links = true) {
  return links ? { links: state.links, blockedEdges: state.blockedEdges } : { blockedEdges: state.blockedEdges };
}

function nearestReachable(state, list, extra) {
  const from = effectiveCell(state);
  let best = null;
  let bestLength = Infinity;
  for (const item of list) {
    if (item.taken) continue;
    const path = pathBetween(state.maze, from, item, extra);
    if (path.length > 0 && path.length < bestLength) {
      bestLength = path.length;
      best = item;
    }
  }
  return best;
}

function targetFor(state, link = true) {
  if (state.exitOpen && pathBetween(state.maze, effectiveCell(state), state.maze.exit, extras(state, link)).length > 0) {
    return state.maze.exit;
  }
  return nearestReachable(state, state.relics, extras(state, link)) ?? nearestReachable(state, state.seals, extras(state, link)) ?? state.maze.exit;
}

/** The direction out of the page at a border cell, or null. */
function outward(state, cell) {
  for (const dir of DIRS) {
    if (!inBounds(state.maze, cell.c + dir.dx, cell.r + dir.dy)) return { x: dir.dx, y: dir.dy };
  }
  return null;
}

/**
 * What to press to go from `from` to `next`: a normal step, or, when the next cell is the fold
 * partner but the wall between them stands, a push at the margin.
 */
function intentToward(state, from, next) {
  if (Math.abs(next.c - from.c) + Math.abs(next.r - from.r) === 1) {
    const dir = DIRS.find((entry) => entry.dx === next.c - from.c && entry.dy === next.r - from.r);
    const fromIndex = from.r * state.maze.cols + from.c;
    const nextIndex = next.r * state.maze.cols + next.c;
    if (dir && state.links.get(fromIndex) === nextIndex && hasWall(state.maze, from.c, from.r, dir.bit)) {
      return outward(state, from);
    }
    return { x: dir.dx, y: dir.dy };
  }
  return outward(state, from);
}

/** A driver that keeps its target between ticks, so two equally near targets cannot flip-flop. */
function makeDriver(world, link = true) {
  let target = null;
  return function drive() {
    const state = world.state;
    const from = effectiveCell(state);
    const extra = extras(state, link);
    if (target && (target.taken || pathBetween(state.maze, from, target, extra).length === 0)) target = null;
    if (!target) target = targetFor(state, link);
    const path = pathBetween(state.maze, from, target, extra);
    if (path.length <= 1) {
      target = null;
      world.step(STEP, null);
      return;
    }
    world.step(STEP, intentToward(state, from, path[1]));
  };
}

function pathToExit(state) {
  return pathBetween(state.maze, effectiveCell(state), state.maze.exit, extras(state)).length;
}

/** Walk to `target`, pressing seals first when the road is gated. Returns false if it gives up. */
function walkTo(world, target, link, cap = 6000) {
  for (let i = 0; i < cap; i += 1) {
    const state = world.state;
    if (state.phase !== 'play') return false;
    const from = effectiveCell(state);
    const extra = extras(state, link);
    let path = pathBetween(state.maze, from, target, extra);
    if (path.length === 0) {
      const seal = nearestReachable(state, state.seals, extra);
      if (!seal) return false;
      path = pathBetween(state.maze, from, seal, extra);
    }
    if (path.length <= 1) return true;
    world.step(STEP, intentToward(state, from, path[1]));
  }
  return false;
}

const STOPS = {
  run: (state, world) => state.relicsTaken >= 1 && world.exploredCount() > 90,
  deep: (state, world) => state.relicsTaken >= 2 && world.exploredCount() > 140,
  folio: (state, world) => state.relicsTaken >= 2 && world.exploredCount() > 110,
  grand: (state) => state.exitOpen && pathToExit(state) <= 5 && pathToExit(state) > 1,
  door: (state) => state.exitOpen && pathToExit(state) <= 4 && pathToExit(state) > 1,
};

function stageGeneric(world, name) {
  world.enterFloor(FLOOR_FOR[name]);
  const driver = makeDriver(world);
  const stop = STOPS[name];
  let ticks = 0;
  const cap = 60 * 60 * 8;
  while (ticks < cap) {
    ticks += 1;
    const state = world.state;
    if (state.phase === 'clear') {
      if (name === 'clear') return 'clear';
      if (name === 'win') {
        world.advance();
        return 'win';
      }
      return 'clear';
    }
    if (name === 'win') {
      driver();
      continue;
    }
    if (stop && stop(state, world)) return 'play';
    driver();
  }
  return world.state.phase === 'win' ? 'win' : 'play';
}

function stageFold(world) {
  world.enterFloor(2);
  const driver = makeDriver(world, false);
  for (let i = 0; i < 420 && world.state.phase === 'play' && world.exploredCount() < 80; i += 1) driver();
  if (world.state.phase !== 'play') return 'clear';
  const fold = world.state.folds[0];
  if (!fold) return 'play';
  walkTo(world, fold.a, false);
  while (world.state.player.moving) world.step(STEP, null);
  const p = world.state.player;
  for (const dir of DIRS) {
    if (!inBounds(world.state.maze, p.c + dir.dx, p.r + dir.dy)) {
      world.step(STEP, { x: dir.dx, y: dir.dy });
      break;
    }
  }
  for (let i = 0; i < 14 && world.state.foldT > 0.42; i += 1) world.step(STEP, null);
  world.state.bannerT = Math.max(world.state.bannerT, 3.6);
  return 'play';
}

function stageInk(world) {
  world.enterFloor(3);
  const driver = makeDriver(world);
  for (let i = 0; i < 900 && world.exploredCount() < 80; i += 1) driver();
  const state = world.state;
  while (world.state.player.moving) world.step(STEP, null);
  const p = state.player;
  const walls = DIRS.filter((dir) => inBounds(state.maze, p.c + dir.dx, p.r + dir.dy) && hasWall(state.maze, p.c, p.r, dir.bit));
  if (walls.length > 0) {
    world.step(STEP, { x: walls[0].dx, y: walls[0].dy });
    if (hasWall(state.maze, p.c, p.r, walls[0].bit)) world.useBreach();
    for (let i = 0; i < 8; i += 1) world.step(STEP, null);
    world.useFlare();
    for (let i = 0; i < 8; i += 1) world.step(STEP, null);
    const again = DIRS.filter((dir) => inBounds(state.maze, p.c + dir.dx, p.r + dir.dy) && hasWall(state.maze, p.c, p.r, dir.bit));
    if (again.length > 0) world.step(STEP, { x: again[0].dx, y: again[0].dy });
  }
  world.state.bannerT = Math.max(world.state.bannerT, 3.6);
  return 'play';
}

function stageFlare(world) {
  world.enterFloor(0);
  const driver = makeDriver(world);
  for (let i = 0; i < 240; i += 1) driver();
  world.useFlare();
  for (let i = 0; i < 16; i += 1) world.step(STEP, null);
  return 'play';
}

function stageWin(world) {
  const driver = makeDriver(world);
  let ticks = 0;
  const cap = 60 * 60 * 10;
  while (ticks < cap && world.state.phase !== 'win') {
    ticks += 1;
    if (world.state.phase === 'clear') world.advance();
    else driver();
  }
  return world.state.phase === 'win' ? 'win' : 'play';
}

/**
 * Stage `name` on `world` and return the screen to draw. Any unknown name stages the title over
 * a fresh floor. Every loop is capped so a bug can never hang a screenshot.
 */
export function stageShot(name, world, ui) {
  ui.snapCamera = true;
  ui.time = 18;
  if (!['run', 'deep', 'door', 'folio', 'grand', 'fold', 'ink', 'flare', 'clear', 'win'].includes(name)) return 'title';
  if (name === 'win') return stageWin(world);
  if (name === 'fold') return stageFold(world);
  if (name === 'ink') return stageInk(world);
  if (name === 'flare') return stageFlare(world);
  return stageGeneric(world, name);
}
