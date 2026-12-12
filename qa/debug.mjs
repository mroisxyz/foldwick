import { STEP } from '../game/src/config.js';
import { pathBetween } from '../game/src/maze.js';
import { createWorld } from '../game/src/world.js';

function targetFor(state) {
  let best = null, bestLength = Infinity;
  for (const relic of state.relics) {
    if (relic.taken) continue;
    const path = pathBetween(state.maze, { c: state.player.c, r: state.player.r }, relic);
    if (path.length > 0 && path.length < bestLength) { bestLength = path.length; best = relic; }
  }
  return best ?? state.maze.exit;
}
function drive(world) {
  const state = world.state;
  const target = targetFor(state);
  const path = pathBetween(state.maze, { c: state.player.c, r: state.player.r }, target);
  let intent = null;
  if (path.length > 1) intent = { x: path[1].c - state.player.c, y: path[1].r - state.player.r };
  world.step(STEP, intent);
  return { target, pathLen: path.length, intent };
}
const world = createWorld(20261212);
for (let i = 0; i < 4000; i++) {
  const s = world.state;
  if (s.phase === 'clear') { console.log('clear floor', s.floor+1); world.advance(); continue; }
  const info = drive(world);
  if (i % 500 === 0) {
    console.log(i, 'floor', s.floor+1, 'pos', s.player.c, s.player.r, 'moving', s.player.moving, 'relics', s.relicsTaken+'/'+s.relicsTotal, 'target', info.target.c, info.target.r, 'path', info.pathLen, 'intent', JSON.stringify(info.intent), 'phase', s.phase);
  }
}
const s = world.state;
console.log('end floor', s.floor+1, 'pos', s.player.c, s.player.r, 'relics', s.relicsTaken+'/'+s.relicsTotal, 'exit', s.maze.exit, 'open', s.exitOpen, 'phase', s.phase, 'moving', s.player.moving, 'move', s.player.move);
