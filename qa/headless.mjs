// Headless QA: plays a whole run with a simple solver (nearest reachable relic, then a wax
// seal, then the exit) through every floor to the win, checking the world's invariants on the
// way. It also stages every screenshot scene and exercises the tools, so a broken rule or a
// hanging scene fails here before a browser is opened.

import assert from 'node:assert/strict';
import { FLOORS, STEP } from '../game/src/config.js';
import { DIRS, hasWall, inBounds, pathBetween } from '../game/src/maze.js';
import { stageShot } from '../game/src/shots.js';
import { createWorld } from '../game/src/world.js';

function effectiveCell(state) {
  const p = state.player;
  return p.moving ? { c: p.toC, r: p.toR } : { c: p.c, r: p.r };
}

function extras(state) {
  return { blockedEdges: state.blockedEdges };
}

function targetFor(state) {
  const from = effectiveCell(state);
  const extra = extras(state);
  if (state.exitOpen && pathBetween(state.maze, from, state.maze.exit, extra).length > 0) return state.maze.exit;
  let best = null;
  let bestLength = Infinity;
  for (const relic of state.relics) {
    if (relic.taken) continue;
    const path = pathBetween(state.maze, from, relic, extra);
    if (path.length > 0 && path.length < bestLength) {
      bestLength = path.length;
      best = relic;
    }
  }
  if (best) return best;
  for (const seal of state.seals) {
    if (seal.taken) continue;
    const path = pathBetween(state.maze, from, seal, extra);
    if (path.length > 0 && path.length < bestLength) {
      bestLength = path.length;
      best = seal;
    }
  }
  return best ?? state.maze.exit;
}

function outward(state, cell) {
  for (const dir of DIRS) {
    if (!inBounds(state.maze, cell.c + dir.dx, cell.r + dir.dy)) return { x: dir.dx, y: dir.dy };
  }
  return null;
}

function intentToward(state, from, next) {
  if (Math.abs(next.c - from.c) + Math.abs(next.r - from.r) === 1) {
    const dir = DIRS.find((entry) => entry.dx === next.c - from.c && entry.dy === next.r - from.r);
    const fromIndex = from.r * state.maze.cols + from.c;
    const nextIndex = next.r * state.maze.cols + next.c;
    if (dir && state.links.get(fromIndex) === nextIndex && hasWall(state.maze, from.c, from.r, dir.bit)) return outward(state, from);
    return { x: dir.dx, y: dir.dy };
  }
  return outward(state, from);
}

function drive(world, memory) {
  const state = world.state;
  const from = effectiveCell(state);
  const extra = extras(state);
  if (memory.target && (memory.target.taken || pathBetween(state.maze, from, memory.target, extra).length === 0)) memory.target = null;
  if (!memory.target) memory.target = targetFor(state);
  const path = pathBetween(state.maze, from, memory.target, extra);
  let intent = null;
  if (path.length <= 1) {
    memory.target = null;
    world.step(STEP, null);
    return;
  }
  intent = intentToward(state, from, path[1]);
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
  assert.equal(state.gates.filter((gate) => gate.open).length, state.seals.filter((seal) => seal.taken).length, 'each pressed seal opens its gate');
  for (const [from, to] of state.links) assert.equal(state.links.get(to), from, 'fold links are mutual');
  for (const sentinel of state.sentinels) assert.ok(sentinel.route.includes(sentinel.cell), 'the blot stays on its route');
}

// 1. A full run, floor by floor, to the win.
const world = createWorld(20261212);
const memory = { target: null };
const cleared = [];
let ticks = 0;
const cap = 60 * 60 * 60;
while (world.state.phase !== 'win' && ticks < cap) {
  ticks += 1;
  if (ticks % 97 === 0) checkInvariants(world.state);
  if (world.state.phase === 'clear') {
    cleared.push({
      floor: world.state.floor + 1,
      name: FLOORS[world.state.floor].name,
      time: world.state.floorTime.toFixed(1),
      steps: world.state.floorSteps,
      score: world.state.floorScore,
      grade: world.state.grade,
      seals: world.state.seals.length,
      folds: world.state.folds.length,
      blots: world.state.sentinels.length,
    });
    world.advance();
    continue;
  }
  if (process.env.DEBUG && ticks % 2000 === 0) {
    const s = world.state;
    console.log(`debug @${ticks}: floor ${s.floor + 1} pos ${s.player.c},${s.player.r} moving ${s.player.moving} relics ${s.relicsTaken}/${s.relicsTotal} seals ${s.seals.filter((x) => x.taken).length}/${s.seals.length} open ${s.exitOpen} target ${memory.target ? `${memory.target.c},${memory.target.r}` : '-'} explored ${world.exploredCount()} inv ${s.invuln.toFixed(2)}`);
  }
  drive(world, memory);
}
assert.equal(world.state.phase, 'win', `run reached the win (phase ${world.state.phase}, tick ${ticks})`);
assert.equal(cleared.length, FLOORS.length, 'every floor was cleared');
assert.ok(world.state.score > 0, 'the run scored');
console.log(`full run: win in ${ticks} ticks, ${world.state.time.toFixed(1)}s, ${world.state.steps} steps, score ${world.state.score}`);
for (const floor of cleared) {
  console.log(`  floor ${floor.floor} ${floor.name}: ${floor.time}s, ${floor.steps} steps, ${floor.score} (${floor.grade}) · seals ${floor.seals} folds ${floor.folds} blots ${floor.blots}`);
}

// 2. Tools: a flare unfolds the chart, a breach never throws, a pin toggles.
const tools = createWorld(99);
const before = tools.exploredCount();
assert.equal(tools.useFlare(), true, 'flare is available on floor 1');
assert.ok(tools.exploredCount() > before, 'flare reveals cells');
assert.equal(tools.state.flares, FLOORS[0].flares - 1, 'flare charge spent');
tools.useBreach();
assert.equal(tools.setWaypoint(tools.state.maze.start.c + 1, tools.state.maze.start.r), 'set', 'waypoint set');
assert.equal(tools.setWaypoint(tools.state.maze.start.c + 1, tools.state.maze.start.r), 'clear', 'waypoint clears');
console.log('tools: flare, breach and waypoint behave');

// 3. Floor one teaches: the hints exist, and using the thing retires its hint.
function walkToCell(world, cell) {
  for (let i = 0; i < 5000; i += 1) {
    const state = world.state;
    if (state.phase !== 'play') return false;
    const from = effectiveCell(state);
    const path = pathBetween(state.maze, from, cell, {});
    if (path.length <= 1) return true;
    world.step(STEP, { x: path[1].c - from.c, y: path[1].r - from.r });
  }
  return false;
}

const teach = createWorld(123);
assert.equal(teach.state.folds.length, 1, 'floor one has a fold');
assert.equal(teach.state.hints.length, 3, 'floor one shows three hints');
const breachHint = teach.state.hints.find((hint) => hint.kind === 'breach');
assert.ok(breachHint, 'a breach hint exists');
assert.ok(walkToCell(teach, { c: breachHint.c, r: breachHint.r }), 'walk to the breach hint');
while (teach.state.player.moving) teach.step(STEP, null);
teach.step(STEP, { x: breachHint.dx, y: breachHint.dy });
assert.equal(teach.useBreach(), true, 'the hinted wall breaches');
assert.equal(breachHint.done, true, 'the breach hint retires');

const foldHint = teach.state.hints.find((hint) => hint.kind === 'fold');
assert.ok(foldHint, 'a fold hint exists');
assert.ok(walkToCell(teach, { c: foldHint.c, r: foldHint.r }), 'walk to the fold hint');
while (teach.state.player.moving) teach.step(STEP, null);
let pushed = false;
for (const dir of DIRS) {
  if (!inBounds(teach.state.maze, teach.state.player.c + dir.dx, teach.state.player.r + dir.dy)) {
    teach.step(STEP, { x: dir.dx, y: dir.dy });
    pushed = true;
    break;
  }
}
assert.equal(pushed, true, 'the fold hint is on a margin');
assert.equal(foldHint.done, true, 'the fold hint retires');
console.log('floor one: three hints, breach and fold retire them');

// 4. Every screenshot scene stages and lands on a screen.
for (const name of ['run', 'door', 'deep', 'folio', 'grand', 'fold', 'ink', 'flare', 'clear', 'win']) {
  const sceneWorld = createWorld(7);
  const ui = { snapCamera: true, time: 0 };
  const screen = stageShot(name, sceneWorld, ui);
  assert.ok(['title', 'play', 'clear', 'win'].includes(screen), `shot ${name} returns a screen`);
  console.log(`shot ${name}: ${screen} on floor ${sceneWorld.state.floor + 1}, ${sceneWorld.exploredCount()} cells explored`);
}

console.log('headless QA passed');
