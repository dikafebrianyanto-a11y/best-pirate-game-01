// Senja Corsair — the loop that ties the helm, the world and the paint together.
// Screens: title, play, docked (the harbour trade table), paused, over.
// A ?shot=sail|battle|port|storm&seed=N address stages one screenshot scene
// instead: the world sails forward on autopilot and holds its frame.

import { FIELD, STEP } from './config.js';
import { makeWorld, stepWorld, sellCargo, hireCrew, repairHull, undock, EVENT_SINK, EVENT_HIT, EVENT_PICKUP, EVENT_DOCK, EVENT_OVER } from './world.js';
import { render, dockButtons } from './render.js';
import { makeInput, readHelm } from './input.js';
import {
  ensureAudio, toggleMute, playCannon, playDistantCannon, playHit,
  playSplash, playCoin, playSink, playDock, playCreak,
} from './audio.js';
import { runShot, SHOT_NAMES } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number(params.get('seed') || '1');
const seed = Number.isFinite(seedParam) ? seedParam : 1;

const input = makeInput(canvas);
const view = { width: 0, height: 0, scale: 1, offsetX: 0, offsetY: 0 };

function fitView() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  canvas.width = w;
  canvas.height = h;
  const scale = Math.min(w / FIELD.width, h / FIELD.height);
  view.width = w;
  view.height = h;
  view.scale = scale;
  view.offsetX = (w - FIELD.width * scale) / 2;
  view.offsetY = (h - FIELD.height * scale) / 2;
}
window.addEventListener('resize', fitView);
fitView();

const ui = {
  screen: 'title',
  world: makeWorld((Math.random() * 1e9) | 0),
  lastSplashCount: 0,
  creakTimer: 6,
  startedAt: 0,
};

function newGame() {
  ui.world = makeWorld((Math.random() * 1e9) | 0);
  ui.screen = 'play';
  ui.startedAt = performance.now();
  ui.lastSplashCount = 0;
  announce('Berlayar. Ikuti angin, tenggelamkan kapal musuh, jual muatan di pelabuhan.');
}

function announce(text) {
  if (statusLine) statusLine.textContent = text;
}

/** Sounds for the events the last step raised, then the list is emptied. */
function drainEvents(world) {
  for (const event of world.events) {
    if (event === 'fire') playCannon();
    else if (event === 'enemyFire') playDistantCannon();
    else if (event === EVENT_HIT) playHit();
    else if (event === EVENT_SINK) { playSink(); playCoin(); }
    else if (event === EVENT_PICKUP) playCoin();
    else if (event === EVENT_DOCK) playDock();
    else if (event === EVENT_OVER) announce('Kapal karam. Tekan R untuk berlayar lagi.');
  }
  world.events.length = 0;
  if (world.splashes.length > ui.lastSplashCount) playSplash();
  ui.lastSplashCount = world.splashes.length;
}

/** Trade-table clicks and keys while docked. */
function dockAction(point, helm) {
  const world = ui.world;
  if (helm.restart) { newGame(); return; }
  const key = helm.key1 ? 'sell' : helm.key2 ? 'hire' : helm.key3 ? 'repair' : null;
  if (key) { doDockAction(key); return; }
  if (helm.leave) { undock(world); ui.screen = 'play'; return; }
  if (!point) return;
  for (const button of dockButtons()) {
    if (point.x >= button.x && point.x <= button.x + button.w && point.y >= button.y && point.y <= button.y + button.h) {
      doDockAction(button.id);
      return;
    }
  }
}

function doDockAction(id) {
  const world = ui.world;
  if (id === 'sell') {
    const value = sellCargo(world);
    if (value > 0) playCoin();
    else announce('Tidak ada muatan untuk dijual.');
  } else if (id === 'hire') {
    if (hireCrew(world, 4)) playCoin();
    else announce('Emas tak cukup, atau kapal sudah penuh awak.');
  } else if (id === 'repair') {
    if (repairHull(world) > 0) playCoin();
    else announce('Lambung sudah utuh, atau emas habis.');
  } else if (id === 'leave') {
    undock(world);
    ui.screen = 'play';
  }
}

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  // Snapshot the press edges before readHelm consumes them: dock keys and the
  // leave key must fire once per press, not once per held frame.
  const pressed = new Set(input.pressed);
  const helm = readHelm(input, view.scale, view.offsetX, view.offsetY);
  const world = ui.world;

  if (ui.screen === 'title') {
    if (input.mouseDown || pressed.size > 0) {
      ensureAudio();
      newGame();
    }
    // The title screen still shows the sea alive behind it. The backdrop ship
    // cannot sink: its hull is restored after every step.
    stepWorld(world, { left: false, right: false, sailUp: false, sailDown: false, aimX: world.player.x, aimY: world.player.y - 200, fire: false, dock: false }, STEP);
    world.player.hull = world.player.maxHull;
    world.over = false;
    drainEvents(world);
  } else if (ui.screen === 'play') {
    if (helm.pause) { ui.screen = 'paused'; last = now; return; }
    if (helm.mute) toggleMute();
    if (helm.restart) { newGame(); last = now; return; }
    accumulator += Math.min(0.1, (now - last) / 1000);
    while (accumulator >= STEP) {
      stepWorld(world, helm, STEP);
      accumulator -= STEP;
    }
    drainEvents(world);
    if (world.over) ui.screen = 'over';
    else if (world.docked) ui.screen = 'docked';
    ui.creakTimer -= (now - last) / 1000;
    if (ui.creakTimer <= 0) {
      ui.creakTimer = 6 + Math.random() * 6;
      playCreak();
    }
  } else if (ui.screen === 'docked') {
    const point = input.mouseDown
      ? { x: (input.mouseX - view.offsetX) / view.scale, y: (input.mouseY - view.offsetY) / view.scale }
      : null;
    const dockHelm = {
      key1: pressed.has('Digit1'),
      key2: pressed.has('Digit2'),
      key3: pressed.has('Digit3'),
      leave: pressed.has('KeyE') || pressed.has('Escape'),
      restart: pressed.has('KeyR'),
    };
    dockAction(point, dockHelm);
    if (helm.mute) toggleMute();
    drainEvents(world);
    if (!world.docked) ui.screen = 'play';
  } else if (ui.screen === 'paused') {
    if (helm.pause || helm.restart) {
      if (helm.restart) newGame();
      else ui.screen = 'play';
    }
  } else if (ui.screen === 'over') {
    if (helm.restart || input.mouseDown) newGame();
  }
  last = now;
  render(ctx, world, ui, view);
}

// ---- staged screenshot mode: one frame, held still ----

if (shotName && SHOT_NAMES.includes(shotName)) {
  document.title = `Senja Corsair — shot ${shotName}`;
  const world = runShot(shotName, seed);
  ui.world = world;
  ui.screen = 'play';
  render(ctx, world, ui, view);
  announce(`Screenshot scene ${shotName}, seed ${seed}.`);
  // &download=1 saves the frame as a JPEG, a real render of the game's code.
  if (params.get('download') === '1') {
    const name = params.get('name') || `${shotName}.jpg`;
    setTimeout(() => {
      canvas.toBlob((blob) => {
        if (!blob) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 5000);
      }, 'image/jpeg', 0.85);
    }, 300);
  }
} else {
  document.title = 'Senja Corsair — Bajak Laut Nusantara';
  requestAnimationFrame(frame);
}
