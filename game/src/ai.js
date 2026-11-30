// The autopilot: a steady hand that sails the staged screenshot scenes.
// It steers toward a point on the chart, keeps the sails full, and fires the
// broadside the moment an enemy wanders into the cannon arc — the same helm a
// player would hold, only tireless. The live game never uses it.

import { FIELD, PLAYER } from './config.js';
import { angleTo, clamp, dist, wrapAngle } from './random.js';

/**
 * A helm for this step, steering `ship` toward (tx, ty).
 * Returns the same shape main.js feeds the world: left/right, sail steps, aim, fire.
 */
export function helmToward(world, tx, ty, fireAt) {
  const ship = world.player;
  const want = Math.atan2(ty - ship.y, tx - ship.x);
  const turn = angleTo(ship.heading, want);
  const helm = {
    left: turn < -0.08,
    right: turn > 0.08,
    sailUp: false,
    sailDown: false,
    aimX: ship.aimX,
    aimY: ship.aimY,
    fire: false,
    dock: false,
  };
  // Keep the sails full unless the target is nearly dead ahead into the wind.
  if (ship.sail < 2) helm.sailUp = true;
  // Aim the guns where the enemy is, and fire when the arc covers it.
  if (fireAt) {
    helm.aimX = fireAt.x;
    helm.aimY = fireAt.y;
    const aimAngle = Math.atan2(fireAt.y - ship.y, fireAt.x - ship.x);
    const off = Math.abs(angleTo(ship.heading, aimAngle));
    const d = dist(ship.x, ship.y, fireAt.x, fireAt.y);
    helm.fire = d < PLAYER.range && d > 60;
    void off;
  } else {
    helm.aimX = ship.x + Math.cos(ship.heading + 0.5) * 260;
    helm.aimY = ship.y + Math.sin(ship.heading + 0.5) * 260;
    helm.fire = false;
  }
  return helm;
}

/** The nearest enemy still afloat, or null when the sea is empty. */
export function nearestEnemy(world) {
  let best = null;
  let bestD = Infinity;
  for (const enemy of world.enemies) {
    if (enemy.hull <= 0) continue;
    const d = dist(world.player.x, world.player.y, enemy.x, enemy.y);
    if (d < bestD) { bestD = d; best = enemy; }
  }
  return best;
}

/**
 * The battle pilot: chase the nearest enemy, hold a firing line off its beam,
 * and keep the broadside talking. Used by the battle screenshot scene.
 */
export function battleHelm(world) {
  const enemy = nearestEnemy(world);
  if (!enemy) return helmToward(world, FIELD.width / 2, FIELD.height / 2, null);
  // Close to just inside gun range, then circle the enemy's beam.
  const d = dist(world.player.x, world.player.y, enemy.x, enemy.y);
  const toEnemy = Math.atan2(enemy.y - world.player.y, enemy.x - world.player.x);
  const orbit = wrapAngle(toEnemy + Math.PI / 2.3);
  const tx = enemy.x + Math.cos(orbit) * (d > 260 ? -120 : 120);
  const ty = enemy.y + Math.sin(orbit) * (d > 260 ? -120 : 120);
  const helm = helmToward(world, tx, ty, enemy);
  return helm;
}

/**
 * The harbour pilot: make for a port and stop beside its quay.
 * Returns the helm; the caller docks when the ship is slow and close.
 */
export function harbourHelm(world, port) {
  const ship = world.player;
  const d = dist(ship.x, ship.y, port.x, port.y) - port.radius;
  const helm = helmToward(world, port.x, port.y, nearestEnemy(world));
  if (d < 90 && ship.sail > 0) helm.sailDown = true;
  if (d < 46) helm.sailDown = true;
  helm.dock = d < 60 && ship.speed < 30;
  return helm;
}

/** Clamp a helm's aim inside the chart, so the arc never points off the page. */
export function clampAim(helm) {
  helm.aimX = clamp(helm.aimX, 0, FIELD.width);
  helm.aimY = clamp(helm.aimY, 0, FIELD.height);
  return helm;
}
