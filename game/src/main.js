// Boot and the one loop. Input is read every frame, the world advances in fixed 1/60 s steps and
// the renderer paints what is there. Screens: title, play, paused, clear and win. ?seed=N fixes
// the run; ?shot=run|door|deep|folio|clear|win stages a deterministic scene for a screenshot,
// and &loop=1 keeps that scene repainting so a browser test can measure its frame rate.

import { BEST_KEY, STEP } from './config.js';
import { createAudio } from './audio.js';
import {
  ACTION_BREACH,
  ACTION_CONFIRM,
  ACTION_FLARE,
  ACTION_MUTE,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import { seedCode } from './format.js';
import { minimapCellAt } from './minimap.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, EVENT } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const loopShot = params.get('loop') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const fixedSeed = Number.isInteger(seedParam) ? seedParam : null;

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas, renderer.toLogical);
const audio = createAudio();
const ui = {
  hit: [],
  pointer: input.pointer,
  camera: { x: 0, y: 0 },
  snapCamera: true,
  dt: 1 / 60,
  time: 0,
  best: 0,
  muted: false,
  clearT: 0,
  copyNote: 0,
};
let currentSeed = fixedSeed ?? Math.floor(Math.random() * 4294967296);
let world = createWorld(currentSeed);
let screen = 'title';

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off in private windows: the best then lasts this visit only.
  }
}

ui.best = readBest();

function announce(message) {
  statusLine.textContent = message;
}

function startRun(seedValue = null) {
  if (seedValue !== null) currentSeed = seedValue >>> 0;
  else if (fixedSeed !== null) currentSeed = fixedSeed;
  else currentSeed = Math.floor(Math.random() * 4294967296);
  world = createWorld(currentSeed);
  screen = 'play';
  ui.snapCamera = true;
  ui.camera.x = 0;
  ui.camera.y = 0;
  ui.clearT = 0;
  ui.copyNote = 0;
  audio.startAmbient();
  audio.setTension(0);
  announce(`Run started. Floor 1. Find the relics, unseal the door, escape.`);
}

function advanceFloor() {
  world.advance();
  ui.clearT = 0;
  if (world.state.phase === 'win') {
    screen = 'win';
    if (world.state.score > ui.best) {
      ui.best = world.state.score;
      saveBest(ui.best);
    }
  } else {
    screen = 'play';
    ui.snapCamera = true;
    audio.setTension(0);
  }
}

async function copySeed() {
  const code = seedCode(world.state.seed);
  try {
    await navigator.clipboard.writeText(code);
  } catch {
    const area = document.createElement('textarea');
    area.value = code;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try { document.execCommand('copy'); } catch { /* no clipboard here; the code is on screen anyway */ }
    area.remove();
  }
  ui.copyNote = 2;
}

function handleActions() {
  const actions = input.takeActions();
  if (actions & ACTION_MUTE) {
    ui.muted = audio.toggle();
    announce(ui.muted ? 'Sound off.' : 'Sound on.');
  }
  if (screen === 'title') {
    if (actions & ACTION_CONFIRM) startRun();
    return;
  }
  if (screen === 'play') {
    if (actions & ACTION_PAUSE) {
      screen = 'paused';
      announce('Paused.');
    } else {
      if (actions & ACTION_FLARE) world.useFlare();
      if (actions & ACTION_BREACH) world.useBreach();
    }
    return;
  }
  if (screen === 'paused') {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = 'play';
      announce('Resumed.');
    } else if (actions & ACTION_RESTART) startRun();
    return;
  }
  if (screen === 'clear') {
    if (actions & (ACTION_CONFIRM | ACTION_PAUSE)) advanceFloor();
    return;
  }
  if (screen === 'win') {
    if (actions & ACTION_RESTART) startRun();
  }
}

function handleClicks() {
  const clicks = input.takeClicks();
  if (clicks.length === 0) return;
  for (const click of clicks) {
    for (const region of ui.hit) {
      if (click.x < region.x || click.x > region.x + region.w || click.y < region.y || click.y > region.y + region.h) continue;
      if (region.kind === 'minimap') {
        if (screen !== 'play') break;
        const cell = minimapCellAt(region, world.state.maze, click.x, click.y);
        if (cell) {
          const result = world.setWaypoint(cell.c, cell.r);
          if (result) audio.play('pin');
        }
        break;
      }
      if (region.enabled === false) break;
      audio.play('click');
      if (region.kind === 'start' || region.kind === 'restart') startRun();
      else if (region.kind === 'resume') screen = 'play';
      else if (region.kind === 'advance') advanceFloor();
      else if (region.kind === 'newSeed') startRun();
      else if (region.kind === 'replaySeed') startRun(world.state.seed);
      else if (region.kind === 'copySeed') copySeed();
      else if (region.kind === 'flare') {
        if (screen === 'play') world.useFlare();
      } else if (region.kind === 'breach') {
        if (screen === 'play') world.useBreach();
      }
      break;
    }
  }
}

function drainWorldEvents() {
  for (const event of world.drainEvents()) {
    if (event === EVENT.CLEAR) {
      screen = 'clear';
      ui.clearT = 0;
    } else if (event === EVENT.WIN) {
      screen = 'win';
      if (world.state.score > ui.best) {
        ui.best = world.state.score;
        saveBest(ui.best);
      }
    } else if (event === EVENT.OPEN) {
      audio.setTension(1);
    }
    audio.play(event, { relics: world.state.relicsTaken });
  }
}

function runShot(name) {
  const staged = stageShot(name, world, ui);
  ui.best = 0;
  ui.clearT = 2;
  window.__foldwick = { screen: staged, state: world.state };
  if (loopShot) {
    let last = performance.now();
    function loop(now) {
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      ui.dt = dt;
      ui.time += dt;
      renderer.draw(world, staged, ui);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
    window.__shotReady = true;
    return;
  }
  let painted = 0;
  function paint() {
    renderer.draw(world, staged, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'paused';
      announce('Paused.');
    }
  });

  announce('Foldwick. Press Space or click Begin to start.');

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    ui.dt = dt;
    ui.time += dt;
    if (ui.copyNote > 0) ui.copyNote = Math.max(0, ui.copyNote - dt);
    handleActions();
    handleClicks();
    if (screen === 'play') {
      accumulator += dt;
      let guard = 0;
      while (accumulator >= STEP && guard < 10) {
        world.step(STEP, input.direction());
        accumulator -= STEP;
        guard += 1;
      }
      if (guard >= 10) accumulator = 0;
    } else {
      accumulator = 0;
      if (screen === 'clear') ui.clearT += dt;
    }
    drainWorldEvents();
    renderer.draw(world, screen, ui);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
