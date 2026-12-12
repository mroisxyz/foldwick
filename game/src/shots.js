// Deterministic scenes for the screenshots the bounty asks for. With ?shot=<name>&seed=<n> the
// page builds a run to an exact moment instead of playing: the same seed and name always paint
// the same frame, so the three or four screenshots are real renders of the game's own code that
// can be retaken any time. Names: title, play, map, exit, clear, victory.

import { shortestPath } from './maze.js';
import {
  SCREEN_CLEAR, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY, revealAround, startRun,
} from './world.js';

/** Walk the fox along a path up to an index, unfolding the paper and inking its trail as it goes. */
function walk(world, path, upto) {
  const p = world.player;
  for (let i = 0; i <= Math.min(upto, path.length - 1); i++) {
    const prev = { x: p.x, y: p.y };
    p.x = path[i].x;
    p.y = path[i].y;
    p.px = p.x;
    p.py = p.y;
    world.steps += 1;
    world.trail.set(p.y * world.maze.w + p.x, 0);
    if (p.x !== prev.x) p.facing = { x: Math.sign(p.x - prev.x), y: 0 };
    else if (p.y !== prev.y) p.facing = { x: 0, y: Math.sign(p.y - prev.y) };
    revealAround(world);
  }
}

/**
 * Build the world into the named scene and return what the shell should show beside it
 * ({ mapOpen }). now is the page clock the staged timers are measured from.
 */
export function stageShot(world, name, now) {
  if (name === 'title' || !name) {
    world.screen = SCREEN_TITLE;
    return { mapOpen: false };
  }

  startRun(world, now);
  const path = shortestPath(world.maze, { x: 1, y: 1 }, world.exit);
  const fraction = { play: 0.42, map: 0.55, exit: 0.93, clear: 0.97, victory: 0.97 }[name] ?? 0.42;
  walk(world, path, Math.floor(path.length * fraction));

  if (name === 'exit' || name === 'clear' || name === 'victory') {
    for (const seal of world.seals) seal.taken = true;
    world.sealsTaken = world.seals.length;
    world.exitOpen = true;
  } else if (name === 'play' || name === 'map') {
    // One seal already pressed, so the HUD shows progress.
    if (world.seals.length > 0) {
      world.seals[0].taken = true;
      world.sealsTaken = 1;
    }
  }

  if (name === 'exit') {
    world.hint = { path: shortestPath(world.maze, world.player, world.exit), until: now + 1e9 };
    world.hintUsed = true;
    world.message = { text: 'The red gate swings open!', until: now + 1e9 };
  }

  world.elapsed = { play: 83400, map: 121600, exit: 168900, clear: 171200, victory: 402500 }[name] ?? 83400;
  world.startedAt = now - world.elapsed;
  if (name === 'victory') {
    world.floor = 2;
    world.loadedLast = true;
    world.parMs = 420000;
    world.steps = 612;
    world.screen = SCREEN_VICTORY;
  } else if (name === 'clear') {
    world.parMs = 150000;
    world.screen = SCREEN_CLEAR;
  } else {
    world.screen = SCREEN_PLAY;
  }
  world.steps = name === 'victory' ? 612 : Math.max(world.steps, { play: 148, map: 213, exit: 331, clear: 338 }[name] ?? 148);
  return { mapOpen: name === 'map' };
}
