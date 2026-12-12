// Maze generation and queries, with no browser and no drawing: a grid of cells, each holding a
// bitmask of its standing walls. A randomised depth-first carve makes a perfect maze; a few
// extra walls are knocked out on higher floors so there is more than one route. Queries can
// carry extras (fold links, closed wax gates, blocked cells) so pathfinding sees the floor's
// real topology. Everything is plain arrays and runs in the browser and in headless Node.

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

export const DIRS = [
  { name: 'north', bit: N, dx: 0, dy: -1, opposite: S },
  { name: 'east', bit: E, dx: 1, dy: 0, opposite: W },
  { name: 'south', bit: S, dx: 0, dy: 1, opposite: N },
  { name: 'west', bit: W, dx: -1, dy: 0, opposite: E },
];

export function cellIndex(maze, c, r) {
  return r * maze.cols + c;
}

export function cellOf(maze, index) {
  const c = index % maze.cols;
  return { c, r: (index - c) / maze.cols };
}

export function inBounds(maze, c, r) {
  return c >= 0 && r >= 0 && c < maze.cols && r < maze.rows;
}

export function hasWall(maze, c, r, bit) {
  return (maze.walls[r * maze.cols + c] & bit) !== 0;
}

/** Remove the wall `bit` from (c, r) and its pair from the cell on the other side. */
export function carve(maze, c, r, dir) {
  maze.walls[r * maze.cols + c] &= ~dir.bit;
  const nc = c + dir.dx;
  const nr = r + dir.dy;
  if (inBounds(maze, nc, nr)) maze.walls[nr * maze.cols + nc] &= ~dir.opposite;
}

export function wallCount(maze, c, r) {
  let count = 0;
  for (const dir of DIRS) if (hasWall(maze, c, r, dir.bit)) count += 1;
  return count;
}

export function openDirs(maze, c, r) {
  const open = [];
  for (const dir of DIRS) if (!hasWall(maze, c, r, dir.bit)) open.push(dir);
  return open;
}

export function edgeKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

/**
 * Visit every cell one step from `index`: open maze neighbours first, then the fold link if
 * this cell has one. `extra` is optional and holds any of `links` (a Map with both directions),
 * `blockedEdges` (a Set of edgeKey) and `blockedCells` (a Set of cell indexes).
 */
export function eachNeighbor(maze, index, extra, visit) {
  const c = index % maze.cols;
  const r = (index - c) / maze.cols;
  const blockedCells = extra?.blockedCells;
  const blockedEdges = extra?.blockedEdges;
  for (const dir of DIRS) {
    if (hasWall(maze, c, r, dir.bit)) continue;
    const nc = c + dir.dx;
    const nr = r + dir.dy;
    if (!inBounds(maze, nc, nr)) continue;
    const next = nr * maze.cols + nc;
    if (blockedCells?.has(next)) continue;
    if (blockedEdges?.has(edgeKey(index, next))) continue;
    visit(next);
  }
  const link = extra?.links?.get(index);
  if (link !== undefined && !blockedCells?.has(link)) visit(link);
}

/** Breadth-first distance in cells from `from`; -1 where it never reaches. */
export function distanceField(maze, from, extra) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = new Int32Array(maze.cols * maze.rows);
  let head = 0;
  let tail = 0;
  const start = cellIndex(maze, from.c, from.r);
  dist[start] = 0;
  queue[tail] = start;
  tail += 1;
  while (head < tail) {
    const index = queue[head];
    head += 1;
    eachNeighbor(maze, index, extra, (next) => {
      if (dist[next] !== -1) return;
      dist[next] = dist[index] + 1;
      queue[tail] = next;
      tail += 1;
    });
  }
  return dist;
}

/** Which cells are reachable from `from`, as a 0/1 array. */
export function reachableSet(maze, from, extra) {
  const dist = distanceField(maze, from, extra);
  const set = new Uint8Array(dist.length);
  for (let i = 0; i < dist.length; i += 1) set[i] = dist[i] >= 0 ? 1 : 0;
  return set;
}

/** The shortest cell path from `from` to `to`, both included, or an empty array. */
export function pathBetween(maze, from, to, extra) {
  const size = maze.cols * maze.rows;
  const prev = new Int32Array(size).fill(-2);
  const queue = new Int32Array(size);
  const start = cellIndex(maze, from.c, from.r);
  const goal = cellIndex(maze, to.c, to.r);
  let head = 0;
  let tail = 0;
  prev[start] = -1;
  queue[tail] = start;
  tail += 1;
  while (head < tail) {
    const index = queue[head];
    head += 1;
    if (index === goal) break;
    eachNeighbor(maze, index, extra, (next) => {
      if (prev[next] !== -2) return;
      prev[next] = index;
      queue[tail] = next;
      tail += 1;
    });
  }
  if (prev[goal] === -2) return [];
  const path = [];
  for (let index = goal; index !== -1; index = prev[index]) path.push(cellOf(maze, index));
  return path.reverse();
}

/** Cells with three walls: the pockets a walker has to turn around in. */
export function deadEnds(maze) {
  const found = [];
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      if (wallCount(maze, c, r) === 3) found.push({ c, r });
    }
  }
  return found;
}

/**
 * Carve a new maze. `loops` extra walls are removed after the carve, so 0 is a perfect maze
 * and higher floors have alternate routes. The exit is the reachable cell farthest from the
 * start, which makes every floor a real journey rather than a short hop.
 */
export function createMaze(cols, rows, random, loops = 0) {
  const maze = {
    cols,
    rows,
    walls: new Uint8Array(cols * rows).fill(N | E | S | W),
  };
  const start = { c: 0, r: Math.floor(rows / 2) };
  const seen = new Uint8Array(cols * rows);
  const stack = [start];
  seen[cellIndex(maze, start.c, start.r)] = 1;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const candidates = [];
    for (const dir of DIRS) {
      const nc = current.c + dir.dx;
      const nr = current.r + dir.dy;
      if (inBounds(maze, nc, nr) && !seen[nr * cols + nc]) candidates.push({ dir, c: nc, r: nr });
    }
    if (candidates.length === 0) {
      stack.pop();
      continue;
    }
    const choice = candidates[Math.floor(random() * candidates.length)];
    carve(maze, current.c, current.r, choice.dir);
    seen[choice.r * cols + choice.c] = 1;
    stack.push({ c: choice.c, r: choice.r });
  }

  for (let i = 0; i < loops; i += 1) {
    const c = Math.floor(random() * (cols - 1));
    const r = Math.floor(random() * (rows - 1));
    const dir = random() < 0.5 ? DIRS[1] : DIRS[2];
    const nc = c + dir.dx;
    const nr = r + dir.dy;
    if (inBounds(maze, nc, nr) && hasWall(maze, c, r, dir.bit)) carve(maze, c, r, dir);
  }

  const dist = distanceField(maze, start);
  let exit = start;
  let far = -1;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const d = dist[r * cols + c];
      if (d > far) {
        far = d;
        exit = { c, r };
      }
    }
  }
  const pockets = deadEnds(maze)
    .filter((cell) => !(cell.c === start.c && cell.r === start.r) && !(cell.c === exit.c && cell.r === exit.r))
    .map((cell) => ({ ...cell, dist: dist[cell.r * cols + cell.c] }))
    .sort((a, b) => b.dist - a.dist);
  return { cols, rows, walls: maze.walls, start, exit, dist, pockets };
}
