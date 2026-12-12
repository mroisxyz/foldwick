// The pop-up hedge itself: a perfect maze carved by recursive backtracking on a cell grid,
// written into a tile grid of walls and floors, plus the graph helpers the game needs on it
// (what is open, the shortest way between two tiles, the farthest tile, the open cells).
//
// Tiles: 1 is hedge (a wall), 0 is path. The grid is (cols * 2 + 1) by (rows * 2 + 1), so every
// cell sits at an odd coordinate and every carved passage is one tile wide.

/** The four ways a fox or a blot can step, in the order the generator tries them. */
export const STEPS = [
  { x: 1, y: 0, name: 'right' },
  { x: -1, y: 0, name: 'left' },
  { x: 0, y: 1, name: 'down' },
  { x: 0, y: -1, name: 'up' },
];

/**
 * Carve a perfect maze of cols x rows cells: a tile grid `w` by `h` (odd), every cell reachable
 * from every other by exactly one path. Uses the random function for the carving order, so the
 * same seed draws the same hedge.
 */
export function createMaze(cols, rows, random) {
  const w = cols * 2 + 1;
  const h = rows * 2 + 1;
  const tiles = new Uint8Array(w * h).fill(1);
  const visited = new Uint8Array(cols * rows);
  const stack = [{ cx: 0, cy: 0 }];
  visited[0] = 1;
  tiles[w + 1] = 0; // the first cell, at tile (1, 1)

  while (stack.length > 0) {
    const cell = stack[stack.length - 1];
    const options = [];
    for (const step of STEPS) {
      const nx = cell.cx + step.x;
      const ny = cell.cy + step.y;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push({ nx, ny, step });
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const { nx, ny, step } = options[Math.floor(random() * options.length)];
    visited[ny * cols + nx] = 1;
    const tx = cell.cx * 2 + 1;
    const ty = cell.cy * 2 + 1;
    tiles[(ty + step.y) * w + (tx + step.x)] = 0; // the passage between the two cells
    tiles[(ny * 2 + 1) * w + (nx * 2 + 1)] = 0; // the neighbour cell itself
    stack.push({ cx: nx, cy: ny });
  }
  return { w, h, cols, rows, tiles };
}

/** Whether a tile is inside the grid and walked on (a floor, not a hedge). */
export function isOpen(maze, x, y) {
  if (x < 0 || y < 0 || x >= maze.w || y >= maze.h) return false;
  return maze.tiles[y * maze.w + x] === 0;
}

/** Every open tile, as {x, y}, in reading order. */
export function openTiles(maze) {
  const list = [];
  for (let y = 1; y < maze.h; y += 2) {
    for (let x = 1; x < maze.w; x += 2) {
      if (isOpen(maze, x, y)) list.push({ x, y });
    }
  }
  return list;
}

/**
 * Breadth-first distances from one tile over the open tiles: an Int32Array with -1 for a tile
 * never reached (hedge or unreachable). The maze is perfect, so every floor is reached.
 */
export function distancesFrom(maze, start) {
  const dist = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [start];
  dist[start.y * maze.w + start.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    const d = dist[at.y * maze.w + at.x];
    for (const step of STEPS) {
      const nx = at.x + step.x;
      const ny = at.y + step.y;
      if (!isOpen(maze, nx, ny)) continue;
      const i = ny * maze.w + nx;
      if (dist[i] !== -1) continue;
      dist[i] = d + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

/** The open tile farthest from `start`, a good place to hide the way out. */
export function farthestTile(maze, start) {
  const dist = distancesFrom(maze, start);
  let best = start;
  let bestD = -1;
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const d = dist[y * maze.w + x];
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return best;
}

/**
 * The shortest way from one tile to another over the open tiles: the tiles after `from` up to
 * and including `to`, or an empty list when no way exists. Breadth first, parents remembered.
 */
export function shortestPath(maze, from, to) {
  if (!isOpen(maze, from.x, from.y) || !isOpen(maze, to.x, to.y)) return [];
  const prev = new Int32Array(maze.w * maze.h).fill(-1);
  const queue = [from];
  const goal = to.y * maze.w + to.x;
  prev[from.y * maze.w + from.x] = from.y * maze.w + from.x;
  for (let head = 0; head < queue.length; head++) {
    const at = queue[head];
    if (at.y * maze.w + at.x === goal) break;
    for (const step of STEPS) {
      const nx = at.x + step.x;
      const ny = at.y + step.y;
      if (!isOpen(maze, nx, ny)) continue;
      const i = ny * maze.w + nx;
      if (prev[i] !== -1) continue;
      prev[i] = at.y * maze.w + at.x;
      queue.push({ x: nx, y: ny });
    }
  }
  if (prev[goal] === -1) return [];
  const path = [];
  let at = goal;
  while (at !== prev[at]) {
    path.push({ x: at % maze.w, y: Math.floor(at / maze.w) });
    at = prev[at];
  }
  path.reverse();
  return path;
}
