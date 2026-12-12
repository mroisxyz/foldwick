// Determinism and reachability fuzz for the floor generator. For each of many seeds and every
// floor it asserts: the same seed plans the same maze and contents; the maze is fully connected;
// every relic, wax seal and the exit are reachable once the seals you can reach are pressed;
// folds are mutual links between distinct cells; and no two placed things share a cell.
//
//   node qa/fuzz.mjs [seeds]

import assert from 'node:assert/strict';
import { FLOORS } from '../game/src/config.js';
import { planFloor } from '../game/src/floorPlan.js';
import { cellIndex, distanceField, edgeKey, reachableSet } from '../game/src/maze.js';

const seedCount = Number(process.argv[2] ?? 220);

function hashPlan(plan) {
  let hash = 2166136261;
  const feed = (value) => {
    hash ^= value & 255;
    hash = Math.imul(hash, 16777619) >>> 0;
  };
  for (const wall of plan.maze.walls) feed(wall);
  const cells = [
    plan.start,
    plan.exit,
    ...plan.relics,
    ...plan.gates.map((gate) => gate.seal),
    ...plan.pickups,
    ...plan.folds.flatMap((fold) => [fold.a, fold.b]),
  ];
  for (const cell of cells) {
    feed(cell.c);
    feed(cell.r);
  }
  for (const [from, to] of plan.links) {
    feed(from);
    feed(to);
  }
  return hash;
}

function closure(plan) {
  const { maze, start, gates, links } = plan;
  const opened = new Set();
  let reach = null;
  let changed = true;
  while (changed) {
    changed = false;
    const blockedEdges = new Set();
    for (const gate of gates) if (!opened.has(gate.id)) blockedEdges.add(edgeKey(gate.a, gate.b));
    reach = reachableSet(maze, start, { links, blockedEdges });
    for (const gate of gates) {
      if (opened.has(gate.id)) continue;
      if (reach[cellIndex(maze, gate.seal.c, gate.seal.r)]) {
        opened.add(gate.id);
        changed = true;
      }
    }
  }
  return { reach, opened };
}

function checkPlan(plan, floor, seed) {
  const tag = `seed ${seed} floor ${floor + 1}`;
  const maze = plan.maze;

  // Connectivity: in a perfect maze with a few loops every cell is reachable.
  const plain = distanceField(maze, plan.start);
  for (let i = 0; i < plain.length; i += 1) assert.ok(plain[i] >= 0, `${tag}: every cell reachable (${i})`);

  // Mutual fold links between distinct cells.
  const foldCells = new Set();
  for (const fold of plan.folds) {
    const a = cellIndex(maze, fold.a.c, fold.a.r);
    const b = cellIndex(maze, fold.b.c, fold.b.r);
    assert.notEqual(a, b, `${tag}: a fold joins two cells`);
    assert.equal(plan.links.get(a), b, `${tag}: fold link a->b`);
    assert.equal(plan.links.get(b), a, `${tag}: fold link b->a`);
    assert.ok(!foldCells.has(a) && !foldCells.has(b), `${tag}: fold cells are distinct`);
    foldCells.add(a);
    foldCells.add(b);
  }

  // No two placed things share a cell.
  const taken = new Map();
  const place = (cell, what) => {
    const key = `${cell.c},${cell.r}`;
    if (taken.has(key)) assert.fail(`${tag}: ${what} overlaps ${taken.get(key)} at ${key}`);
    taken.set(key, what);
  };
  place(plan.start, 'start');
  place(plan.exit, 'exit');
  for (const fold of plan.folds) {
    place(fold.a, 'fold');
    place(fold.b, 'fold');
  }
  for (const relic of plan.relics) place(relic, 'relic');
  for (const gate of plan.gates) place(gate.seal, 'seal');
  for (const pickup of plan.pickups) place(pickup, 'pickup');

  // Reachability with the real key closure.
  const { reach, opened } = closure(plan);
  assert.equal(opened.size, plan.gates.length, `${tag}: every seal can be reached`);
  for (const relic of plan.relics) assert.ok(reach[cellIndex(maze, relic.c, relic.r)], `${tag}: relic reachable`);
  assert.ok(reach[cellIndex(maze, plan.exit.c, plan.exit.r)], `${tag}: exit reachable`);

  // Sentinels patrol real cycles.
  for (const sentinel of plan.sentinels) {
    assert.ok(sentinel.route.length >= 7, `${tag}: blot loop has length`);
    for (let i = 0; i < sentinel.route.length; i += 1) {
      const at = sentinel.route[i];
      const next = sentinel.route[(i + 1) % sentinel.route.length];
      const dc = Math.abs((at % maze.cols) - (next % maze.cols));
      const dr = Math.abs(Math.floor(at / maze.cols) - Math.floor(next / maze.cols));
      assert.equal(dc + dr, 1, `${tag}: blot loop step ${i} is adjacent`);
    }
  }

  // Determinism: planning the same seed and floor again gives the same layout.
  const again = planFloor(seed, floor);
  assert.equal(hashPlan(again), hashPlan(plan), `${tag}: same seed, same layout`);
}

let checked = 0;
for (let s = 0; s < seedCount; s += 1) {
  const seed = (Math.imul(s + 1, 2654435761) ^ 0x5f356495) >>> 0;
  for (let floor = 0; floor < FLOORS.length; floor += 1) {
    const plan = planFloor(seed, floor);
    checkPlan(plan, floor, seed);
    checked += 1;
  }
}
console.log(`fuzz passed: ${checked} floor layouts (${seedCount} seeds × ${FLOORS.length} floors)`);
