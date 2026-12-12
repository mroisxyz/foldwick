// Lays out one floor's contents on a freshly carved maze: relics, tool pickups, fold portals,
// wax-sealed gates and blot patrol loops. Every choice is seeded and every layout is checked
// with a key-closure reachability pass (walk what you can reach, open any seal you reach, walk
// again) so a floor can never be generated in a soft-locked state. A failed layout is simply
// retried with the next derived seed, which keeps the whole run deterministic.

import { FLOORS } from './config.js';
import {
  cellIndex,
  cellOf,
  createMaze,
  edgeKey,
  openDirs,
  pathBetween,
  reachableSet,
} from './maze.js';
import { createRandom, seedFor } from './random.js';

const PICKUP_FLARE = 'flare';
const PICKUP_BREACH = 'breach';

function borderCells(maze) {
  const cells = [];
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      if (c === 0 || r === 0 || c === maze.cols - 1 || r === maze.rows - 1) cells.push({ c, r });
    }
  }
  return cells;
}

function adjacent(a, b) {
  return Math.abs(a.c - b.c) + Math.abs(a.r - b.r) === 1;
}

/**
 * Open every seal you can reach, then every gate behind it, and so on. Returns the final
 * reachable set and the ids of the gates that opened.
 */
function keyClosure(maze, start, gates, links) {
  const opened = new Set();
  let reach = null;
  let changed = true;
  while (changed) {
    changed = false;
    const blockedEdges = new Set();
    for (const gate of gates) {
      if (!opened.has(gate.id)) blockedEdges.add(edgeKey(gate.a, gate.b));
    }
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

function attemptPlan(seed, floorIndex, attempt) {
  const spec = FLOORS[floorIndex];
  const random = createRandom(seedFor(seed, 5000 + floorIndex * 211 + attempt * 37));
  const maze = createMaze(spec.cols, spec.rows, random, spec.loops);
  const start = maze.start;
  const exit = maze.exit;
  const used = new Set([cellIndex(maze, start.c, start.r), cellIndex(maze, exit.c, exit.r)]);

  // Fold portals: two torn margins of the page, far apart, paired across the sheet.
  const folds = [];
  const links = new Map();
  const border = borderCells(maze).filter((cell) => !used.has(cellIndex(maze, cell.c, cell.r)));
  for (let i = border.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = border[i];
    border[i] = border[j];
    border[j] = swap;
  }
  const foldCells = border.slice().sort((a, b) => {
    const da = maze.dist[a.r * maze.cols + a.c];
    const db = maze.dist[b.r * maze.cols + b.c];
    return da - db;
  });
  while (folds.length < spec.folds && foldCells.length >= 2) {
    const a = foldCells.shift();
    let partner = -1;
    for (let k = foldCells.length - 1; k >= 0; k -= 1) {
      if (Math.abs(a.c - foldCells[k].c) + Math.abs(a.r - foldCells[k].r) >= 4) { partner = k; break; }
    }
    if (partner < 0) break;
    const b = foldCells[partner];
    foldCells.splice(partner, 1);
    const ia = cellIndex(maze, a.c, a.r);
    const ib = cellIndex(maze, b.c, b.r);
    if (used.has(ia) || used.has(ib)) continue;
    used.add(ia);
    used.add(ib);
    links.set(ia, ib);
    links.set(ib, ia);
    folds.push({ a, b, id: folds.length });
  }

  // Gates: one open corridor on the road to the exit, shut until its wax seal is pressed.
  const path = pathBetween(maze, start, exit, { links });
  const gates = [];
  const gateEdges = new Set();
  for (let i = 0; i < spec.seals; i += 1) {
    const anchor = Math.min(path.length - 3, Math.max(2, Math.round(path.length * (0.52 + 0.14 * i))));
    let found = null;
    for (let spread = 0; spread < path.length && found === null; spread += 1) {
      for (const pos of [anchor + spread, anchor - spread]) {
        if (pos < 1 || pos >= path.length - 1) continue;
        const a = path[pos];
        const b = path[pos + 1];
        if (!adjacent(a, b)) continue;
        const ia = cellIndex(maze, a.c, a.r);
        const ib = cellIndex(maze, b.c, b.r);
        if (gateEdges.has(edgeKey(ia, ib))) continue;
        if (used.has(ia) || used.has(ib)) continue;
        found = { a, b, ia, ib };
        break;
      }
    }
    if (found === null) return null;
    gateEdges.add(edgeKey(found.ia, found.ib));
    used.add(found.ia);
    used.add(found.ib);
    gates.push({ id: i, a: found.ia, b: found.ib, seal: null });
  }

  // Seals live in the component the wisp can reach before any gate opens, so every seal is fair.
  const closedEdges = new Set(gates.map((gate) => edgeKey(gate.a, gate.b)));
  const startSet = reachableSet(maze, start, { links, blockedEdges: closedEdges });
  const pockets = maze.pockets.slice();
  for (let i = pockets.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = pockets[i];
    pockets[i] = pockets[j];
    pockets[j] = swap;
  }
  const freeCells = [];
  for (let index = 0; index < startSet.length; index += 1) if (startSet[index] && !used.has(index)) freeCells.push(cellOf(maze, index));

  function takeCell(pool, onlyReachable) {
    while (pool.length > 0) {
      const cell = pool.pop();
      const index = cellIndex(maze, cell.c, cell.r);
      if (used.has(index)) continue;
      if (onlyReachable && !startSet[index]) continue;
      used.add(index);
      return cell;
    }
    return null;
  }

  for (const gate of gates) {
    const cell = takeCell(pockets, true) ?? takeCell(freeCells, true);
    if (cell === null) return null;
    gate.seal = cell;
  }

  // Relics can sit behind a gate: the closure proves the player can still reach them.
  const relics = [];
  const relicPool = maze.pockets.filter((cell) => !used.has(cellIndex(maze, cell.c, cell.r))).sort((a, b) => b.dist - a.dist);
  for (let i = 0; i < spec.relics; i += 1) {
    const cell = takeCell(relicPool, false) ?? takeCell(freeCells, false);
    if (cell === null) return null;
    relics.push(cell);
  }

  const pickups = [];
  for (let i = 0; i < 1; i += 1) {
    const cell = takeCell(pockets, true) ?? takeCell(freeCells, true);
    if (cell === null) return null;
    pickups.push({ ...cell, kind: PICKUP_FLARE });
  }
  if (floorIndex >= 1) {
    const cell = takeCell(pockets, true) ?? takeCell(freeCells, true);
    if (cell === null) return null;
    pickups.push({ ...cell, kind: PICKUP_BREACH });
  }

  // The blot's loop: a cycle through a junction, drawn from the real maze.
  const sentinels = [];
  const junctions = [];
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      if (openDirs(maze, c, r).length >= 2) junctions.push(cellOf(maze, r * maze.cols + c));
    }
  }
  for (let i = junctions.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const swap = junctions[i];
    junctions[i] = junctions[j];
    junctions[j] = swap;
  }
  for (let i = 0; i < spec.sentinels; i += 1) {
    let route = null;
    for (const junction of junctions) {
      const hub = cellIndex(maze, junction.c, junction.r);
      if (used.has(hub)) continue;
      const open = openDirs(maze, junction.c, junction.r);
      if (open.length < 2) continue;
      const n1 = hub + open[0].dy * maze.cols + open[0].dx;
      const n2 = hub + open[1].dy * maze.cols + open[1].dx;
      const blocked = new Set([edgeKey(hub, n1), edgeKey(hub, n2)]);
      const around = pathBetween(maze, cellOf(maze, n1), cellOf(maze, n2), { blockedEdges: blocked });
      if (around.length < 6) continue;
      const startIndex = cellIndex(maze, start.c, start.r);
      const exitIndex = cellIndex(maze, exit.c, exit.r);
      const touchesStartOrExit = hub === startIndex || hub === exitIndex || around.some((cell) => {
        const index = cellIndex(maze, cell.c, cell.r);
        return index === startIndex || index === exitIndex;
      });
      if (touchesStartOrExit) continue;
      route = [hub, ...around.map((cell) => cellIndex(maze, cell.c, cell.r))];
      used.add(hub);
      break;
    }
    if (route === null) return null;
    sentinels.push({ route, speed: 2.15, offset: random() * route.length });
  }

  const closure = keyClosure(maze, start, gates, links);
  for (const relic of relics) if (!closure.reach[cellIndex(maze, relic.c, relic.r)]) return null;
  if (!closure.reach[cellIndex(maze, exit.c, exit.r)]) return null;
  if (closure.opened.size !== gates.length) return null;

  return {
    maze,
    start,
    exit,
    links,
    folds,
    gates,
    relics,
    pickups,
    sentinels,
  };
}

/** A fully laid-out, solvability-checked floor. Falls back to a plain layout if every try fails. */
export function planFloor(seed, floorIndex) {
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const plan = attemptPlan(seed, floorIndex, attempt);
    if (plan) return plan;
  }
  const spec = FLOORS[floorIndex];
  const random = createRandom(seedFor(seed, 9000 + floorIndex));
  const maze = createMaze(spec.cols, spec.rows, random, spec.loops);
  const relics = maze.pockets.slice(0, spec.relics).map((cell) => ({ c: cell.c, r: cell.r }));
  return {
    maze,
    start: maze.start,
    exit: maze.exit,
    links: new Map(),
    folds: [],
    gates: [],
    relics,
    pickups: [],
    sentinels: [],
  };
}
