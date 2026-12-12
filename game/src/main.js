// The shell: boot, the one loop, screens, input and sound wiring. It reads the world's events
// and turns them into sound, moves the run between title, play, pause, cleared floor and
// victory, and - under ?shot=<name> - paints a staged scene instead of playing, for the
// screenshots the entry hands in.

import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import {
  SCREEN_CLEAR, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_VICTORY,
  advanceFloor, askHint, createWorld, startRun, takeEvents, togglePause, tryStep, updateWorld,
} from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, formatTime, hudLayout, inRect } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

let mapOpen = false;
let best = readBest();
let savedVictory = false;
let lastStepSound = false;
const ui = { now: 0, mapOpen, mouse: input.mouse, best };

/** The best finished run, from an earlier visit, or null. */
function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    return typeof value.ms === 'number' ? value : null;
  } catch {
    return null;
  }
}

/** Remember a finished run when it beats the best one. */
function saveBest(ms, steps) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify({ ms, steps }));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

/** What screen readers hear. */
function announce(text) {
  statusLine.textContent = text;
}

/** Turn the world's events into the game's voices. */
function playEvents() {
  for (const event of takeEvents(world)) {
    if (event === 'step') {
      lastStepSound = !lastStepSound;
      audio.step(lastStepSound);
    } else if (event === 'seal') audio.seal();
    else if (event === 'hit') audio.hit();
    else if (event === 'gateOpen') audio.gate();
    else if (event === 'hint') audio.hint();
    else if (event === 'clear') audio.clear();
    else if (event === 'locked') audio.locked();
    else if (event === 'bump') audio.bump();
  }
}

/** Begin a run from the title (or start over after a victory). */
function begin(now) {
  audio.unlock();
  audio.ui();
  startRun(world, now);
  mapOpen = false;
  savedVictory = false;
  announce(`Floor 1. Find ${world.seals.length} wax seals, then the red gate.`);
}

/** Enter, click or a button: what the current screen does next. */
function confirm(now) {
  if (world.screen === SCREEN_TITLE) begin(now);
  else if (world.screen === SCREEN_CLEAR) {
    audio.ui();
    advanceFloor(world, now);
    announce(world.screen === SCREEN_VICTORY ? 'The last fold is behind you.' : `Floor ${world.floor + 1}: ${world.seals.length} seals.`);
  } else if (world.screen === SCREEN_VICTORY) begin(now);
  else if (world.screen === SCREEN_PAUSED) togglePause(world);
}

/** A click at a canvas point: the menus take any click, the HUD takes its own buttons. */
function click(point, now) {
  if (world.screen === SCREEN_TITLE || world.screen === SCREEN_CLEAR || world.screen === SCREEN_VICTORY || world.screen === SCREEN_PAUSED) {
    confirm(now);
    return;
  }
  if (world.screen !== SCREEN_PLAY) return;
  if (mapOpen) {
    mapOpen = false;
    return;
  }
  const layout = hudLayout(canvas.clientWidth, canvas.clientHeight, world);
  if (inRect(layout.hint, point)) {
    if (askHint(world, now)) audio.unlock();
    playEvents();
    return;
  }
  if (inRect(layout.minimap, point)) {
    audio.ui();
    mapOpen = !mapOpen;
    return;
  }
  if (inRect(layout.pause, point)) {
    audio.ui();
    togglePause(world);
  }
}

/** One frame: read input, advance the world, paint it. */
function frame(now) {
  const dt = Math.min(100, now - (frame.last ?? now));
  frame.last = now;
  ui.now = now;
  ui.mapOpen = mapOpen;
  ui.best = best;

  const dir = input.direction();
  if (dir !== null && world.screen === SCREEN_PLAY) tryStep(world, dir);
  if (input.pressed('hint') && askHint(world, now)) audio.unlock();
  if (input.pressed('map')) mapOpen = !mapOpen;
  if (input.pressed('pause')) togglePause(world);
  if (input.pressed('confirm')) confirm(now);
  if (input.pressed('restart') && world.screen !== SCREEN_TITLE) begin(now);
  for (const point of input.takeClicks()) click(point, now);

  updateWorld(world, dt, now);
  playEvents();

  if (world.screen === SCREEN_VICTORY && !savedVictory) {
    savedVictory = true;
    if (!best || world.elapsed < best.ms) {
      saveBest(world.elapsed, world.steps);
      best = readBest();
    }
    audio.win();
    announce(`Escaped in ${formatTime(world.elapsed)} with ${world.steps} steps.`);
  }

  renderer.draw(world, ui);
  input.endFrame();
  requestAnimationFrame(frame);
}

// Shot mode: paint one staged scene twice (fonts settle) and signal the taker.
if (shot) {
  const now = performance.now();
  const staged = stageShot(world, shot, now);
  mapOpen = staged.mapOpen;
  ui.now = now;
  ui.mapOpen = mapOpen;
  ui.best = shot === 'victory' ? { ms: 380100, steps: 590 } : null;
  let painted = 0;
  const paint = () => {
    renderer.draw(world, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  announce('Foldwick. Press Enter or click to begin.');
  requestAnimationFrame(frame);
}
