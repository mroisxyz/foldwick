// The deterministic scenes behind ?shot=run|door|deep|clear|win. Each one plays the real rules
// forward with a small autopilot (walk to the nearest uncollected relic, then to the exit), so a
// screenshot is an honest frame of a run and the same seed always stages the same frame.

import { FLOORS, STEP } from './config.js';
import { pathBetween } from './maze.js';

/** Where the wisp will be once the move in flight lands: the autopilot plans from there. */
function effectiveCell(state) {
  const p = state.player;
  return p.moving ? { c: p.toC, r: p.toR } : { c: p.c, r: p.r };
}

function targetFor(state) {
  const from = effectiveCell(state);
  let best = null;
  let bestLength = Infinity;
  for (const relic of state.relics) {
    if (relic.taken) continue;
    const path = pathBetween(state.maze, from, relic);
    if (path.length > 0 && path.length < bestLength) {
      bestLength = path.length;
      best = relic;
    }
  }
  return best ?? state.maze.exit;
}

function drive(world) {
  const state = world.state;
  const from = effectiveCell(state);
  const target = targetFor(state);
  const path = pathBetween(state.maze, from, target);
  let intent = null;
  if (path.length > 1) {
    intent = { x: path[1].c - from.c, y: path[1].r - from.r };
  }
  world.step(STEP, intent);
}

function pathToExit(state) {
  const from = effectiveCell(state);
  return pathBetween(state.maze, from, state.maze.exit).length;
}

function reached(name, state, world) {
  if (name === 'run') return state.floor === 1 && state.relicsTaken >= 1 && world.exploredCount() > 30;
  if (name === 'deep') return state.floor === 3 && state.relicsTaken >= 2 && world.exploredCount() > 80;
  if (name === 'door') return state.floor === 2 && state.exitOpen && pathToExit(state) <= 4 && pathToExit(state) > 1;
  return false;
}

/**
 * Stage `name` on `world` and return the screen to draw. Any unknown name stages the title over
 * a fresh floor. The loop is capped so a bug can never hang a screenshot.
 */
export function stageShot(name, world, ui) {
  ui.snapCamera = true;
  ui.time = 18;
  if (name !== 'run' && name !== 'deep' && name !== 'door' && name !== 'clear' && name !== 'win') {
    return 'title';
  }
  let ticks = 0;
  const cap = 60 * 60 * 12;
  while (ticks < cap) {
    ticks += 1;
    const state = world.state;
    if (state.phase === 'win') return 'win';
    if (state.phase === 'clear') {
      if (name === 'clear' && state.floor === 1) return 'clear';
      if (name === 'win') {
        world.advance();
        continue;
      }
      if (state.floor >= FLOORS.length - 1) return 'clear';
      world.advance();
      continue;
    }
    if (reached(name, state, world)) {
      if (name === 'clear') return 'play';
      return 'play';
    }
    drive(world);
  }
  return world.state.phase === 'win' ? 'win' : 'play';
}
