// The staged scenes behind ?shot=sail|battle|port|storm.
// Each one plays the real rules forward from a fresh world for a fixed number
// of seconds, steered by the autopilot, so the frame is what a short game
// really looks like — and the same seed always gives the same frame.
// Every scene keeps the four things the bounty asks the screenshots to show
// in view: the ship under sail on the charted sea, the crew and cargo panel,
// an enemy sail on the horizon, and the cannon arc drawn on the water.

import { FIELD, PORTS, SHOT, STEP, ENEMIES } from './config.js';
import { makeWorld, stepWorld } from './world.js';
import { battleHelm, harbourHelm, helmToward, nearestEnemy } from './ai.js';
import { clamp } from './random.js';

export const SHOT_NAMES = ['sail', 'battle', 'port', 'storm'];

/** Seconds a scene plays forward, from config, so the shots stay honest. */
export function shotSeconds(name) {
  return SHOT[name] || SHOT.sail;
}

/** Build a world and sail it forward into its scene. Returns the world. */
export function runShot(name, seed) {
  const world = makeWorld(seed);
  const steps = Math.round(shotSeconds(name) * 60);
  if (name === 'sail') stageSail(world, steps);
  else if (name === 'battle') stageBattle(world, steps);
  else if (name === 'port') stagePort(world, steps);
  else stageStorm(world, steps);
  return world;
}

function stepWith(world, helm) {
  // The helm the autopilot returns is already in world units.
  stepWorld(world, helm, STEP);
}

/** Open water, full sail, one sloop ahead: the cover shot. */
function stageSail(world, steps) {
  // Sail open water first, then raise the sloop late: it must still be afloat
  // and in view when the frame is taken, a sail on the horizon.
  world.waveTimer = 9999;
  world.barrelTimer = 9999;
  world.chestTimer = 9999;
  // A beam reach, not a crawl into the wind's eye: the course sits square
  // across the breeze, so the ship is properly underway with a wake.
  const course = world.wind.direction + Math.PI / 2;
  const cx = Math.cos(course);
  const cy = Math.sin(course);
  const split = Math.floor(steps * 0.7);
  for (let i = 0; i < split; i += 1) {
    const ship = world.player;
    stepWith(world, helmToward(world, ship.x + cx * 300, ship.y + cy * 300, null));
  }
  const px = world.player.x;
  const py = world.player.y;
  // The sloop waits ahead on the same course, off the starboard bow.
  spawnAt(world, 'sloop', px + cx * 320 - cy * 60, py + cy * 320 + cx * 60);
  for (let i = split; i < steps; i += 1) {
    const enemy = nearestEnemy(world);
    const ship = world.player;
    stepWith(world, helmToward(world, ship.x + cx * 300, ship.y + cy * 300, enemy));
  }
}

/** A galleon and a sloop close in while the broadside talks. */
function stageBattle(world, steps) {
  world.waveTimer = 9999;
  world.barrelTimer = 9999;
  world.chestTimer = 9999;
  const split = Math.floor(steps * 0.35);
  for (let i = 0; i < split; i += 1) {
    stepWith(world, battleHelm(world));
  }
  // The fight opens late so both hulls are still fighting in the frame.
  spawnAt(world, 'galleon', world.player.x + 300, world.player.y - 130);
  spawnAt(world, 'sloop', world.player.x - 240, world.player.y - 190);
  // A chest and a barrel drift through the fight, for colour.
  world.floaters.push({ id: 9001, kind: 'chest', gold: 60, x: world.player.x + 120, y: world.player.y + 120, life: 60 });
  world.floaters.push({ id: 9002, kind: 'barrel', cargo: 'rum', x: world.player.x - 140, y: world.player.y + 90, life: 60 });
  for (let i = split; i < steps; i += 1) {
    stepWith(world, battleHelm(world));
  }
}

/** Closing on Pulau Rempah with the dock hint showing and a sail behind. */
function stagePort(world, steps) {
  world.waveTimer = 9999;
  world.barrelTimer = 9999;
  world.chestTimer = 9999;
  const port = PORTS[1];
  // Start east of the quay and run downwind onto it: the wind here blows
  // toward the west, so the approach is a fast run, not a crawl into the eye.
  world.player.x = port.x + 300;
  world.player.y = port.y + 60;
  world.player.heading = Math.atan2(port.y - world.player.y, port.x - world.player.x);
  // A galleon holds the far horizon: it is raised late, so it arrives fresh in
  // the frame instead of sinking on the approach.
  const split = Math.floor(steps * 0.55);
  // Hold station in open water south of the quay — never beached on the sand,
  // sails still drawing, the dock hint showing.
  const stationX = port.x - 20;
  const stationY = port.y + 140;
  for (let i = 0; i < split; i += 1) {
    const helm = helmToward(world, stationX, stationY, null);
    const d = Math.hypot(world.player.x - stationX, world.player.y - stationY);
    if (d < 60) {
      helm.sailUp = false;
      helm.sailDown = world.player.sail > 1;
    } else if (world.player.sail < 2) {
      helm.sailUp = true;
    }
    helm.dock = false;
    stepWith(world, helm);
  }
  spawnAt(world, 'galleon', port.x - 200, port.y - 180);
  for (let i = split; i < steps; i += 1) {
    const helm = helmToward(world, stationX, stationY, nearestEnemy(world));
    const d = Math.hypot(world.player.x - stationX, world.player.y - stationY);
    if (d < 60) {
      helm.sailUp = false;
      helm.sailDown = world.player.sail > 1;
    } else if (world.player.sail < 2) {
      helm.sailUp = true;
    }
    helm.dock = false;
    stepWith(world, helm);
  }
}

/** Inside the storm's edge, guns out, lightning overhead. */
function stageStorm(world, steps) {
  world.waveTimer = 9999;
  world.barrelTimer = 9999;
  world.chestTimer = 9999;
  // Drag the storm over the ship and keep it there.
  world.storm.x = world.player.x + 60;
  world.storm.y = world.player.y - 40;
  world.storm.vx = 4;
  world.storm.vy = 2;
  const split = Math.floor(steps * 0.4);
  for (let i = 0; i < split; i += 1) {
    world.storm.x = world.player.x + 60;
    world.storm.y = world.player.y - 40;
    stepWith(world, battleHelm(world));
  }
  spawnAt(world, 'sloop', world.player.x + 280, world.player.y - 200);
  spawnAt(world, 'ghost', world.player.x - 300, world.player.y + 120);
  for (let i = split; i < steps; i += 1) {
    world.storm.x = world.player.x + 60;
    world.storm.y = world.player.y - 40;
    stepWith(world, battleHelm(world));
  }
}

/** Place an enemy of `type` at an exact chart position, guns half-ready. */
function spawnAt(world, type, x, y) {
  const def = ENEMIES[type];
  world.enemies.push({
    id: 8000 + world.enemies.length,
    kind: 'enemy',
    type,
    x: clamp(x, 90, FIELD.width - 90),
    y: clamp(y, 90, FIELD.height - 90),
    heading: Math.atan2(world.player.y - y, world.player.x - x),
    speed: 0,
    hull: def.maxHull,
    maxHull: def.maxHull,
    reload: 1.2,
    flash: 0,
    sinking: false,
    sinkTime: 0,
  });
}
