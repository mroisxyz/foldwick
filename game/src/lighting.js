// 2D visibility by ray casting: from a point in a cell, walk each ray in small steps and stop
// it at the first wall it crosses. The returned polygon wraps around corners, so a light drawn
// inside it spills down corridors and leaves real shadows behind walls. Pure geometry, no
// canvas, no browser.

import { E, N, S, W, hasWall, inBounds } from './maze.js';

function wallBetween(maze, c1, r1, c2, r2) {
  if (c2 === c1 + 1) return hasWall(maze, c1, r1, E);
  if (c2 === c1 - 1) return hasWall(maze, c1, r1, W);
  if (r2 === r1 + 1) return hasWall(maze, c1, r1, S);
  if (r2 === r1 - 1) return hasWall(maze, c1, r1, N);
  return true;
}

/**
 * Points of the visibility polygon around (ox, oy), in cell units, at `rays` directions and no
 * farther than `radius` cells. The first point is not included: the caller closes the polygon
 * back to the origin.
 */
export function castLight(maze, ox, oy, radius, rays) {
  const points = [];
  const startC = Math.floor(ox);
  const startR = Math.floor(oy);
  const step = 4 / 54;
  for (let i = 0; i < rays; i += 1) {
    const angle = (i / rays) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let dist = 0;
    let pc = startC;
    let pr = startR;
    while (dist < radius) {
      dist += step;
      const c = Math.floor(ox + dx * dist);
      const r = Math.floor(oy + dy * dist);
      if (c === pc && r === pr) continue;
      if (!inBounds(maze, c, r)) break;
      let blocked;
      if (c !== pc && r !== pr) blocked = wallBetween(maze, pc, pr, c, pr) || wallBetween(maze, pc, pr, pc, r);
      else blocked = wallBetween(maze, pc, pr, c, r);
      if (blocked) {
        dist -= step * 0.5;
        break;
      }
      pc = c;
      pr = r;
    }
    const reach = Math.min(dist, radius);
    points.push({ x: ox + dx * reach, y: oy + dy * reach });
  }
  return points;
}
