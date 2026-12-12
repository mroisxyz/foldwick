// Headless QA: plays a whole run with a simple solver (nearest relic, then the exit) through
// every floor to the win, checking the world's invariants on the way. It also stages every
// screenshot scene and exercises the tools, so a broken rule or a hanging scene fails here
// before a browser is opened.

import assert from 'node:assert/strict';
import { FLOORS, STEP } from '../game/src/config.js';
import { pathBetween } from '../game/src/maze.js';
import { stageShot } from '../game/src/shots.js';
import { createWorld } from '../game/src/world.js';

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
  if (path.length > 1) intent = { x: path[1].c - from.c, y: path[1].r - from.r };
  world.step(STEP, intent);
}

function checkInvariants(state) {
  const maze = state.maze;
  assert.ok(state.player.c >= 0 && state.player.c < maze.cols, 'player column inside the maze');
  assert.ok(state.player.r >= 0 && state.player.r < maze.rows, 'player row inside the maze');
  assert.ok(Number.isFinite(state.time) && state.time >= 0, 'clock is finite');
  assert.ok(state.relicsTaken <= state.relicsTotal, 'never more relics than the floor holds');
  assert.ok(state.flares >= 0 && state.breaches >= 0, 'tool counts never go negative');
  assert.ok(state.explored[state.player.r * maze.cols + state.player.c] === 1, 'the cell you stand in is explored');
}

// 1. A full run, floor by floor, to the win.
const world = createWorld(20261212);
const cleared = [];
let ticks = 0;
const cap = 60 * 60 * 60;
while (world.state.phase !== 'win' && ticks < cap) {
  ticks += 1;
  if (ticks % 97 === 0) checkInvariants(world.state);
  if (world.state.phase === 'clear') {
    cleared.push({
      floor: world.state.floor + 1,
      time: world.state.floorTime.toFixed(1),
      steps: world.state.floorSteps,
      score: world.state.floorScore,
      grade: world.state.grade,
    });
    world.advance();
    continue;
  }
  drive(world);
}
assert.equal(world.state.phase, 'win', `run reached the win (phase ${world.state.phase}, tick ${ticks})`);
assert.equal(cleared.length, FLOORS.length, 'every floor was cleared');
assert.ok(world.state.score > 0, 'the run scored');
console.log(`full run: win in ${ticks} ticks, ${world.state.time.toFixed(1)}s, ${world.state.steps} steps, score ${world.state.score}`);
for (const floor of cleared) console.log(`  floor ${floor.floor}: ${floor.time}s, ${floor.steps} steps, ${floor.score} (${floor.grade})`);

// 2. Tools: a flare unfolds the chart, a breach never throws, a pin toggles.
const tools = createWorld(99);
const before = tools.exploredCount();
assert.equal(tools.useFlare(), true, 'flare is available on floor 1');
assert.ok(tools.exploredCount() > before, 'flare reveals cells');
assert.equal(tools.state.flares, FLOORS[0].flares - 1, 'flare charge spent');
tools.useBreach();
tools.setWaypoint(tools.state.maze.start.c + 1, tools.state.maze.start.r);
assert.ok(tools.state.waypoint !== null, 'waypoint set');
tools.setWaypoint(tools.state.maze.start.c + 1, tools.state.maze.start.r);
assert.equal(tools.state.waypoint, null, 'waypoint toggles off');
console.log('tools: flare, breach and waypoint behave');

// 3. Every screenshot scene stages and lands on a screen.
for (const name of ['run', 'door', 'deep', 'clear', 'win']) {
  const sceneWorld = createWorld(7);
  const ui = { snapCamera: true, time: 0 };
  const screen = stageShot(name, sceneWorld, ui);
  assert.ok(['title', 'play', 'clear', 'win'].includes(screen), `shot ${name} returns a screen`);
  console.log(`shot ${name}: ${screen} on floor ${sceneWorld.state.floor + 1}, ${sceneWorld.exploredCount()} cells explored`);
}

console.log('headless QA passed');
