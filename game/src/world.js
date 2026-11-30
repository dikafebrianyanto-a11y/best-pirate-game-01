// The world: one ship, the sea around it, and everything that floats on it.
// This file owns the state and the step that moves it. It draws nothing and
// hears no input; render.js paints what it leaves behind, main.js drives it.

import {
  FIELD, PLAYER, CREW, CARGO, BURDEN, ENEMIES, PORTS, REEFS, PICKUPS, WAVES, STORM, RANKS, STEP,
} from './config.js';
import { clamp, dist, makeRandom, wrapAngle, angleTo } from './random.js';
import { makeWind, stepWind, pointOfSail } from './wind.js';

export const EVENT_SINK = 'sink';
export const EVENT_HIT = 'hit';
export const EVENT_PICKUP = 'pickup';
export const EVENT_DOCK = 'dock';
export const EVENT_OVER = 'over';

let nextId = 1;

/** A fresh world from a seed. The sea is the same every time for one seed. */
export function makeWorld(seed) {
  const rng = makeRandom(seed);
  const world = {
    seed,
    rng,
    time: 0,
    wind: makeWind(rng),
    player: makePlayer(),
    enemies: [],
    balls: [],
    splashes: [],
    particles: [],
    floaters: [],
    messages: [],
    storm: { x: 1050, y: 560, vx: -STORM.drift, vy: -6, radius: STORM.radius },
    waveTimer: WAVES.firstAt,
    barrelTimer: PICKUPS.barrelInterval,
    chestTimer: PICKUPS.chestInterval,
    plunder: 0,
    sunk: 0,
    goldEarned: 0,
    over: false,
    overReason: '',
    docked: null,
    shake: 0,
    events: [],
  };
  return world;
}

function makePlayer() {
  return {
    id: 0,
    kind: 'player',
    x: FIELD.width / 2,
    y: FIELD.height / 2 + 60,
    heading: -Math.PI / 2,
    sail: 2,
    speed: 0,
    hull: PLAYER.maxHull,
    maxHull: PLAYER.maxHull,
    crew: PLAYER.startCrew,
    gold: PLAYER.startGold,
    cargo: { ...PLAYER.startCargo },
    reload: 0,
    invulnerable: 0,
    wake: 0,
    aimX: FIELD.width / 2,
    aimY: FIELD.height / 2 - 200,
    firing: false,
    // Muzzle flash timer, for the renderer.
    flash: 0,
  };
}

export function cargoWeight(cargo) {
  let tons = 0;
  for (const key of Object.keys(CARGO)) tons += (cargo[key] || 0) * CARGO[key].weight;
  return tons;
}

export function cargoValue(cargo, prices) {
  let value = 0;
  for (const key of Object.keys(CARGO)) {
    value += (cargo[key] || 0) * Math.round(CARGO[key].base * (prices ? prices[key] : 1));
  }
  return value;
}

export function rankFor(plunder) {
  let rank = RANKS[0];
  for (const entry of RANKS) if (plunder >= entry.gold) rank = entry;
  return rank;
}

export function sailName(level) {
  return ['Layar digulung', 'Setengah layar', 'Layar penuh'][level];
}

function pushMessage(world, text, kind) {
  world.messages.push({ text, kind: kind || 'info', at: world.time });
  if (world.messages.length > 5) world.messages.shift();
}

/** The ship the player is sailing, as the renderer needs it. */
export function playerSpeedTarget(world) {
  const ship = world.player;
  const sailBase = PLAYER.sailSpeeds[ship.sail];
  const windFactor = pointOfSail(world.wind.direction, ship.heading);
  const burden = Math.min(BURDEN.maxSpeedPenalty, cargoWeight(ship.cargo) * BURDEN.speedPerTon);
  return Math.max(0, sailBase * windFactor - burden);
}

export function playerTurnRate(world) {
  const burden = cargoWeight(world.player.cargo) * BURDEN.turnPerTon;
  return Math.max(0.35, PLAYER.turnRate - burden);
}

/** Reload time for the next volley: more hands aboard, faster guns. */
export function reloadTime(world) {
  const crew = world.player.crew;
  return Math.max(PLAYER.minReload, PLAYER.reloadBase - Math.max(0, crew - 6) * PLAYER.reloadPerCrew);
}

/** Step the whole world forward one fixed step. `helm` is the input state. */
export function stepWorld(world, helm, dt) {
  if (world.over) return;
  world.time += dt;
  stepWind(world.wind, world.rng, dt);
  stepStorm(world, dt);
  stepPlayer(world, helm, dt);
  stepEnemies(world, dt);
  stepBalls(world, dt);
  stepFloaters(world, dt);
  stepParticles(world, dt);
  stepWaves(world, dt);
  stepSpawns(world, dt);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 3);
  if (world.player.invulnerable > 0) world.player.invulnerable -= dt;
  if (world.player.flash > 0) world.player.flash -= dt;
  // A big enough crew patches the hull while the ship is out of the fight.
  const ship = world.player;
  if (ship.crew >= PLAYER.repairCrew && ship.hull < ship.maxHull && world.enemies.length === 0) {
    ship.hull = Math.min(ship.maxHull, ship.hull + PLAYER.repairPerCrew * dt);
  }
  if (ship.hull <= 0) {
    ship.hull = 0;
    world.over = true;
    world.overReason = 'Kapalmu karam di perairan Senja.';
    world.events.push(EVENT_OVER);
  }
}

function stepStorm(world, dt) {
  const storm = world.storm;
  storm.x += storm.vx * dt;
  storm.y += storm.vy * dt;
  if (storm.x < -storm.radius) { storm.x = FIELD.width + storm.radius; storm.y = world.rng.range(80, FIELD.height - 80); }
  if (storm.y < -storm.radius) storm.y = FIELD.height + storm.radius;
  if (storm.y > FIELD.height + storm.radius) storm.y = -storm.radius;
  // Inside the cloud the sea chews the hull and the wind shoves the ship.
  const ship = world.player;
  if (dist(ship.x, ship.y, storm.x, storm.y) < storm.radius) {
    ship.hull -= STORM.damage * dt;
    ship.x += Math.cos(world.wind.direction) * STORM.gust * dt;
    ship.y += Math.sin(world.wind.direction) * STORM.gust * dt;
  }
}

function stepPlayer(world, helm, dt) {
  const ship = world.player;
  if (world.docked) {
    ship.speed = 0;
    return;
  }
  // Rudder: A/D or arrows. The helm answers at once; the hull follows.
  const turn = (helm.left ? -1 : 0) + (helm.right ? 1 : 0);
  ship.heading = wrapAngle(ship.heading + turn * playerTurnRate(world) * dt);
  // Sails: W steps up, S steps down, on the press edge only.
  if (helm.sailUp) ship.sail = Math.min(2, ship.sail + 1);
  if (helm.sailDown) ship.sail = Math.max(0, ship.sail - 1);
  const target = playerSpeedTarget(world);
  ship.speed += (target - ship.speed) * Math.min(1, dt * 1.4);
  ship.x += Math.cos(ship.heading) * ship.speed * dt;
  ship.y += Math.sin(ship.heading) * ship.speed * dt;
  // The chart has edges; a ship that reaches one is turned back by the sea.
  if (ship.x < 30) { ship.x = 30; ship.heading = wrapAngle(Math.PI - ship.heading); }
  if (ship.x > FIELD.width - 30) { ship.x = FIELD.width - 30; ship.heading = wrapAngle(Math.PI - ship.heading); }
  if (ship.y < 30) { ship.y = 30; ship.heading = wrapAngle(-ship.heading); }
  if (ship.y > FIELD.height - 30) { ship.y = FIELD.height - 30; ship.heading = wrapAngle(-ship.heading); }
  ship.wake = Math.min(1, ship.wake + (ship.speed > 12 ? dt * 2 : -dt * 2));
  // Reefs tear the hull open.
  for (const reef of REEFS) {
    if (dist(ship.x, ship.y, reef.x, reef.y) < reef.r + 14 && ship.invulnerable <= 0) {
      damageShip(world, ship, 12, 'Karang merobek lambung!');
      ship.invulnerable = 1.2;
      // Bounce off the rock.
      const away = Math.atan2(ship.y - reef.y, ship.x - reef.x);
      ship.heading = away;
    }
  }
  // Islands are solid ground.
  for (const port of PORTS) {
    const d = dist(ship.x, ship.y, port.x, port.y);
    if (d < port.radius + 12) {
      const away = Math.atan2(ship.y - port.y, ship.x - port.x);
      ship.x = port.x + Math.cos(away) * (port.radius + 12);
      ship.y = port.y + Math.sin(away) * (port.radius + 12);
      ship.speed *= 0.4;
    }
  }
  // Aim follows the mouse; Space or click fires the broadside.
  ship.aimX = helm.aimX;
  ship.aimY = helm.aimY;
  if (ship.reload > 0) ship.reload -= dt;
  if (helm.fire && ship.reload <= 0 && ship.sail > 0) {
    fireVolley(world, ship);
  }
  // Docking: E beside a harbour, while nearly stopped.
  if (helm.dock) {
    const port = nearestPort(world, 110);
    if (port && ship.speed < 26) {
      world.docked = port;
      ship.speed = 0;
      ship.sail = 0;
      payWages(world);
      pushMessage(world, `Berlabuh di ${port.name}. ${port.blurb}`, 'port');
      world.events.push(EVENT_DOCK);
    } else if (port) {
      pushMessage(world, 'Perlambat kapal untuk berlabuh (turunkan layar).', 'warn');
    }
  }
}

export function nearestPort(world, maxDist) {
  const ship = world.player;
  let best = null;
  let bestD = maxDist || Infinity;
  for (const port of PORTS) {
    const d = dist(ship.x, ship.y, port.x, port.y) - port.radius;
    if (d < bestD) { bestD = d; best = port; }
  }
  return best;
}

/** Wages are paid at every port call; a crew that goes unpaid loses heart. */
function payWages(world) {
  const ship = world.player;
  const due = ship.crew * CREW.wage;
  if (ship.gold >= due) {
    ship.gold -= due;
    pushMessage(world, `Upah awak dibayar: ${due} emas.`, 'info');
  } else {
    const lost = Math.min(ship.crew - CREW.min, 2);
    ship.crew -= Math.max(0, lost);
    pushMessage(world, `Emas tak cukup untuk upah — ${lost} awak turun dari kapal.`, 'warn');
  }
}

/** Leave a harbour. The sails stay furled until the captain raises them. */
export function undock(world) {
  world.docked = null;
}

/** Sell every crate in the hold at this port's prices. */
export function sellCargo(world) {
  const ship = world.player;
  const port = world.docked;
  if (!port) return 0;
  const value = cargoValue(ship.cargo, port.price);
  if (value <= 0) return 0;
  ship.gold += value;
  world.plunder += value;
  world.goldEarned += value;
  for (const key of Object.keys(CARGO)) ship.cargo[key] = 0;
  pushMessage(world, `Muatan dijual di ${port.name}: +${value} emas.`, 'gold');
  return value;
}

/** Hire hands at the port, if the gold and the berths allow. */
export function hireCrew(world, count) {
  const ship = world.player;
  if (!world.docked) return false;
  const wanted = Math.min(count, CREW.max - ship.crew);
  if (wanted <= 0) return false;
  const cost = wanted * CREW.hireCost;
  if (ship.gold < cost) return false;
  ship.gold -= cost;
  ship.crew += wanted;
  pushMessage(world, `${wanted} awak baru naik ke kapal.`, 'info');
  return true;
}

/** Patch the hull at the port's yard. */
export function repairHull(world) {
  const ship = world.player;
  if (!world.docked) return 0;
  const missing = Math.ceil(ship.maxHull - ship.hull);
  if (missing <= 0) return 0;
  const cost = Math.min(ship.gold, missing);
  if (cost <= 0) return 0;
  ship.gold -= cost;
  ship.hull = Math.min(ship.maxHull, ship.hull + cost);
  pushMessage(world, `Lambung diperbaiki ${cost} poin.`, 'info');
  return cost;
}

function fireVolley(world, ship) {
  const aim = Math.atan2(ship.aimY - ship.y, ship.aimX - ship.x);
  // A broadside fires across the bow's line, not dead ahead: the balls fan out
  // around the aim, so the arc the renderer draws is where they will land.
  for (let i = 0; i < PLAYER.guns; i += 1) {
    const t = PLAYER.guns === 1 ? 0 : i / (PLAYER.guns - 1) - 0.5;
    const angle = aim + t * PLAYER.spread;
    world.balls.push({
      id: nextId++,
      x: ship.x + Math.cos(ship.heading) * 20,
      y: ship.y + Math.sin(ship.heading) * 20,
      vx: Math.cos(angle) * PLAYER.ballSpeed,
      vy: Math.sin(angle) * PLAYER.ballSpeed,
      from: 'player',
      damage: PLAYER.ballDamage,
      life: PLAYER.range / PLAYER.ballSpeed + 0.15,
      travelled: 0,
    });
  }
  ship.reload = reloadTime(world);
  ship.flash = 0.12;
  world.shake = Math.max(world.shake, 0.25);
  world.events.push('fire');
}

function damageShip(world, ship, amount, why) {
  if (ship.invulnerable > 0 && ship.kind === 'player') return;
  ship.hull -= amount;
  world.shake = Math.max(world.shake, 0.4);
  world.events.push(EVENT_HIT);
  if (why) pushMessage(world, why, 'warn');
  burst(world, ship.x, ship.y, 10, '#d8c690');
}

function burst(world, x, y, count, color) {
  for (let i = 0; i < count; i += 1) {
    const a = world.rng.angle();
    const speed = world.rng.range(20, 90);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: world.rng.range(0.4, 0.9),
      maxLife: 0.9,
      size: world.rng.range(2, 5),
      color,
    });
  }
}

function stepEnemies(world, dt) {
  for (const enemy of world.enemies) {
    if (enemy.hull <= 0) continue;
    steerEnemy(world, enemy, dt);
    enemy.x += Math.cos(enemy.heading) * enemy.speed * dt;
    enemy.y += Math.sin(enemy.heading) * enemy.speed * dt;
    enemy.x = clamp(enemy.x, 24, FIELD.width - 24);
    enemy.y = clamp(enemy.y, 24, FIELD.height - 24);
    if (enemy.reload > 0) enemy.reload -= dt;
    const d = dist(enemy.x, enemy.y, world.player.x, world.player.y);
    if (d < enemy.range && enemy.reload <= 0 && !world.docked && !world.over) {
      enemyFire(world, enemy);
    }
    // Ramming hulls: both ships pay for it. Never while safely tied up.
    if (d < 40 && !world.docked && world.player.invulnerable <= 0) {
      damageShip(world, world.player, 8, 'Kapal musuh menabrak lambung!');
      enemy.hull -= 10;
      world.player.invulnerable = 1.0;
      if (enemy.hull <= 0) sinkEnemy(world, enemy);
    }
    // Reefs and islands stop an enemy the same way.
    for (const reef of REEFS) {
      if (dist(enemy.x, enemy.y, reef.x, reef.y) < reef.r + 12) {
        enemy.hull -= 6;
        const away = Math.atan2(enemy.y - reef.y, enemy.x - reef.x);
        enemy.heading = away;
        if (enemy.hull <= 0) sinkEnemy(world, enemy);
      }
    }
  }
  // Sinking wrecks linger a moment, then slip under.
  for (const enemy of world.enemies) {
    if (enemy.hull <= 0 && enemy.sinking) enemy.sinkTime -= dt;
  }
  world.enemies = world.enemies.filter((e) => e.hull > 0 || e.sinkTime > 0);
}

function steerEnemy(world, enemy, dt) {
  const ship = world.player;
  const d = dist(enemy.x, enemy.y, ship.x, ship.y);
  const toPlayer = Math.atan2(ship.y - enemy.y, ship.x - enemy.x);
  const def = ENEMIES[enemy.type];
  let want;
  if (enemy.hull <= def.fleeHull && def.fleeHull > 0) {
    // A beaten ship runs for the horizon.
    want = wrapAngle(toPlayer + Math.PI);
  } else if (d > def.chase) {
    want = toPlayer;
  } else if (d > def.range * 0.8) {
    // Close to gun range, then hold a broadside line across the player's bow.
    want = wrapAngle(toPlayer + Math.PI / 2.4);
  } else {
    want = wrapAngle(toPlayer + Math.PI / 2);
  }
  const turn = clamp(angleTo(enemy.heading, want), -def.turnRate * dt, def.turnRate * dt);
  enemy.heading = wrapAngle(enemy.heading + turn);
  const windFactor = pointOfSail(world.wind.direction, enemy.heading);
  enemy.speed = def.sailSpeed * (0.55 + 0.45 * windFactor);
}

function enemyFire(world, enemy) {
  const ship = world.player;
  const def = ENEMIES[enemy.type];
  const aim = Math.atan2(ship.y - enemy.y, ship.x - enemy.x);
  const spread = 0.22;
  for (let i = 0; i < def.guns; i += 1) {
    const t = def.guns === 1 ? 0 : i / (def.guns - 1) - 0.5;
    const angle = aim + t * spread + world.rng.range(-0.05, 0.05);
    world.balls.push({
      id: nextId++,
      x: enemy.x + Math.cos(enemy.heading) * 16,
      y: enemy.y + Math.sin(enemy.heading) * 16,
      vx: Math.cos(angle) * 430,
      vy: Math.sin(angle) * 430,
      from: 'enemy',
      damage: def.ballDamage,
      life: def.range / 430 + 0.15,
      travelled: 0,
    });
  }
  enemy.reload = def.reload * world.rng.range(0.9, 1.2);
  enemy.flash = 0.12;
  world.events.push('enemyFire');
}

function sinkEnemy(world, enemy) {
  if (enemy.sinking) return;
  enemy.sinking = true;
  enemy.sinkTime = 1.6;
  const def = ENEMIES[enemy.type];
  world.sunk += 1;
  world.plunder += def.gold;
  world.goldEarned += def.gold;
  world.player.gold += def.gold;
  // The wreck spills its cargo over the water: sail through to gather it.
  for (const key of Object.keys(CARGO)) {
    for (let i = 0; i < (def.cargo[key] || 0); i += 1) {
      world.floaters.push({
        id: nextId++,
        kind: 'cargo',
        cargo: key,
        x: enemy.x + world.rng.range(-30, 30),
        y: enemy.y + world.rng.range(-30, 30),
        life: 25,
      });
    }
  }
  burst(world, enemy.x, enemy.y, 26, '#e8b93c');
  burst(world, enemy.x, enemy.y, 18, '#8c1f16');
  pushMessage(world, `${def.name} karam! +${def.gold} emas, muatannya mengapung.`, 'gold');
  world.events.push(EVENT_SINK);
  world.shake = Math.max(world.shake, 0.5);
}

function stepBalls(world, dt) {
  for (const ball of world.balls) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.travelled += Math.hypot(ball.vx, ball.vy) * dt;
    ball.life -= dt;
    // A ball that finds a hull ends its flight there.
    if (ball.from === 'player') {
      for (const enemy of world.enemies) {
        if (enemy.hull <= 0) continue;
        const def = ENEMIES[enemy.type];
        if (dist(ball.x, ball.y, enemy.x, enemy.y) < def.length / 2) {
          enemy.hull -= ball.damage;
          ball.life = 0;
          burst(world, ball.x, ball.y, 8, '#d8c690');
          if (enemy.hull <= 0) sinkEnemy(world, enemy);
          break;
        }
      }
    } else if (!world.docked && world.player.invulnerable <= 0) {
      const ship = world.player;
      if (dist(ball.x, ball.y, ship.x, ship.y) < PLAYER.length / 2) {
        damageShip(world, ship, ball.damage);
        ship.invulnerable = 0.5;
        ball.life = 0;
      }
    }
    if (ball.life <= 0 && ball.travelled > 40) {
      world.splashes.push({ x: ball.x, y: ball.y, life: 0.5, maxLife: 0.5 });
    }
  }
  world.balls = world.balls.filter((b) => b.life > 0 && b.x > -20 && b.x < FIELD.width + 20 && b.y > -20 && b.y < FIELD.height + 20);
  for (const splash of world.splashes) splash.life -= dt;
  world.splashes = world.splashes.filter((s) => s.life > 0);
}

function stepFloaters(world, dt) {
  const ship = world.player;
  for (const floater of world.floaters) {
    floater.life -= dt;
    if (floater.kind === 'cargo' || floater.kind === 'barrel' || floater.kind === 'chest') {
      if (dist(floater.x, floater.y, ship.x, ship.y) < 34) {
        collectFloater(world, floater);
        floater.life = 0;
      }
    }
  }
  world.floaters = world.floaters.filter((f) => f.life > 0);
}

function collectFloater(world, floater) {
  const ship = world.player;
  if (floater.kind === 'cargo' || floater.kind === 'barrel') {
    const key = floater.cargo;
    ship.cargo[key] = (ship.cargo[key] || 0) + 1;
    pushMessage(world, `Memungut ${CARGO[key].name} dari laut.`, 'info');
  } else if (floater.kind === 'chest') {
    const gold = floater.gold;
    ship.gold += gold;
    world.plunder += gold;
    world.goldEarned += gold;
    pushMessage(world, `Peti harta karun! +${gold} emas.`, 'gold');
  }
  world.events.push(EVENT_PICKUP);
}

function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  for (const m of world.messages) {
    // Messages fade after a few seconds; the list is pruned in the renderer.
    void m;
  }
}

function stepWaves(world, dt) {
  world.waveTimer -= dt;
  if (world.waveTimer > 0) return;
  const interval = Math.max(WAVES.intervalMin, WAVES.interval - world.plunder / 40);
  world.waveTimer = interval;
  spawnEnemy(world);
}

function spawnEnemy(world) {
  const rng = world.rng;
  let type = 'sloop';
  if (world.plunder >= WAVES.ghostAt && rng.chance(0.3)) type = 'ghost';
  else if (world.plunder >= WAVES.galleonAt && rng.chance(0.45)) type = 'galleon';
  // Enemy sails appear on the horizon, off the chart's edge, and close in.
  const edge = rng.int(0, 3);
  let x;
  let y;
  if (edge === 0) { x = rng.range(60, FIELD.width - 60); y = 40; }
  else if (edge === 1) { x = rng.range(60, FIELD.width - 60); y = FIELD.height - 40; }
  else if (edge === 2) { x = 40; y = rng.range(60, FIELD.height - 60); }
  else { x = FIELD.width - 40; y = rng.range(60, FIELD.height - 60); }
  const def = ENEMIES[type];
  world.enemies.push({
    id: nextId++,
    kind: 'enemy',
    type,
    x, y,
    heading: Math.atan2(world.player.y - y, world.player.x - x),
    speed: 0,
    hull: def.maxHull,
    maxHull: def.maxHull,
    reload: rng.range(1.5, 3),
    flash: 0,
    sinking: false,
    sinkTime: 0,
  });
  pushMessage(world, `Layar musuh di cakrawala — ${def.name}!`, 'warn');
}

function stepSpawns(world, dt) {
  world.barrelTimer -= dt;
  if (world.barrelTimer <= 0) {
    world.barrelTimer = PICKUPS.barrelInterval + world.rng.range(0, 4);
    const key = world.rng.pick(['rum', 'rum', 'rempah']);
    world.floaters.push({
      id: nextId++,
      kind: 'barrel',
      cargo: key,
      x: world.rng.range(80, FIELD.width - 80),
      y: world.rng.range(80, FIELD.height - 80),
      life: 40,
    });
  }
  world.chestTimer -= dt;
  if (world.chestTimer <= 0) {
    world.chestTimer = PICKUPS.chestInterval + world.rng.range(0, 10);
    const [lo, hi] = PICKUPS.chestGold;
    world.floaters.push({
      id: nextId++,
      kind: 'chest',
      gold: world.rng.int(lo, hi),
      x: world.rng.range(120, FIELD.width - 120),
      y: world.rng.range(120, FIELD.height - 120),
      life: 45,
    });
  }
}

/** How much of the game is over: the renderer dims the sea when this is 1. */
export function overProgress(world) {
  return world.over ? 1 : 0;
}
