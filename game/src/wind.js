// The wind: a direction and a strength that veer slowly and gust in between.
// Sailing lives or dies on the angle between the wind and the bow, so this file
// owns that one question: how fast does a hull go on this point of sail?

import { WIND } from './config.js';
import { clamp, wrapAngle } from './random.js';

/** Fresh wind: a westerly breeze at a middling strength. */
export function makeWind(rng) {
  return {
    direction: rng.range(Math.PI * 0.7, Math.PI * 1.1),
    knots: rng.range(7, 10),
    // A slow sinusoidal gust layered over the veer, so the breeze breathes.
    gustPhase: rng.range(0, Math.PI * 2),
    time: 0,
  };
}

/** Step the wind forward `dt` seconds. */
export function stepWind(wind, rng, dt) {
  wind.time += dt;
  wind.direction = wrapAngle(wind.direction + WIND.veer * dt * (rng.next() - 0.5) * 2);
  const gust = Math.sin(wind.time * 0.35 + wind.gustPhase) * WIND.gust;
  const target = clamp(8 + gust * 3 + Math.sin(wind.time * 0.07) * 2, WIND.minKnots, WIND.maxKnots);
  wind.knots += (target - wind.knots) * Math.min(1, dt * 0.25);
}

/**
 * Speed factor for a heading against the wind, 0 to 1.
 * Running before the wind is full speed, a beam reach nearly so, close-hauled
 * a crawl, and straight into the wind's eye the sails give nothing at all.
 */
export function pointOfSail(windDirection, heading) {
  // 0 = running dead downwind, PI = straight into the wind.
  const off = Math.abs(wrapAngle(heading - windDirection));
  if (off > Math.PI * 0.86) return 0.04; // in irons
  if (off > Math.PI * 0.62) return 0.38; // close-hauled
  if (off > Math.PI * 0.38) return 0.72; // close reach
  if (off > Math.PI * 0.16) return 0.95; // beam reach
  return 1.0; // running
}

/** True wind speed in world units per second at full sail. */
export function windSpeed(wind) {
  return wind.knots * 6.2;
}

/** Compass point name for a direction, for the HUD's wind rose. */
export function compassName(direction) {
  // Canvas angles: 0 is east, -PI/2 is north. Shift so 0 means north, then octant.
  const names = ['Utara', 'Timur Laut', 'Timur', 'Tenggara', 'Selatan', 'Barat Daya', 'Barat', 'Barat Laut'];
  const turned = ((direction + Math.PI / 2) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  return names[Math.round(turned / (Math.PI / 4)) % 8];
}
