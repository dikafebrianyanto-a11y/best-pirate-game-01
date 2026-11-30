// The renderer: everything the eye sees, painted on one canvas.
// The sea is a chart — parchment grid, compass rose, dotted trade routes —
// and on it sail the ships. The HUD is a captain's panel, not a menu bar:
// hull, crew, gold and cargo, always in view beside the wheel.

import { FIELD, PALETTE, PLAYER, CARGO, ENEMIES, PORTS, REEFS, STORM, HUD } from './config.js';
import { cargoWeight, cargoValue, nearestPort, rankFor } from './world.js';
import { compassName } from './wind.js';
import { clamp, lerp } from './random.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = '"Trebuchet MS", Verdana, sans-serif';

/** Dock-trade buttons, in field pixels, shared with main.js hit-testing. */
export function dockButtons() {
  const x = FIELD.width / 2 - 190;
  const y = 470;
  return [
    { id: 'sell', label: '1 · Jual semua muatan', x, y, w: 380, h: 40 },
    { id: 'hire', label: '2 · Rekrut 4 awak', x, y: y + 48, w: 380, h: 40 },
    { id: 'repair', label: '3 · Perbaiki lambung', x, y: y + 96, w: 380, h: 40 },
    { id: 'leave', label: 'E · Lanjutkan pelayaran', x, y: y + 144, w: 380, h: 40 },
  ];
}

/** Paint one frame. `ui` carries the screen: title, play, docked, paused, over. */
export function render(ctx, world, ui, view) {
  ctx.save();
  ctx.clearRect(0, 0, view.width, view.height);
  const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
  const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 14 : 0;
  ctx.translate(view.offsetX + shakeX * view.scale, view.offsetY + shakeY * view.scale);
  ctx.scale(view.scale, view.scale);

  drawSea(ctx, world);
  drawChartDecor(ctx, world);
  drawIslands(ctx, world);
  drawReefs(ctx, world);
  drawStorm(ctx, world);
  drawFloaters(ctx, world);
  drawEnemies(ctx, world);
  drawPlayer(ctx, world, ui);
  drawBalls(ctx, world);
  drawParticles(ctx, world);
  if (ui.screen === 'play' || ui.screen === 'docked') drawCannonArc(ctx, world);
  drawHud(ctx, world, ui);
  drawMessages(ctx, world);
  if (ui.screen === 'title') drawTitle(ctx, world, ui);
  if (ui.screen === 'docked') drawDock(ctx, world, ui);
  if (ui.screen === 'paused') drawPaused(ctx, world, ui);
  if (ui.screen === 'over') drawGameOver(ctx, world, ui);
  ctx.restore();
}

// ---- the charted sea ----

function drawSea(ctx, world) {
  const g = ctx.createLinearGradient(0, 0, FIELD.width, FIELD.height);
  g.addColorStop(0, PALETTE.seaDeep);
  g.addColorStop(0.5, PALETTE.sea);
  g.addColorStop(1, PALETTE.seaLight);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  // Swell: slow-moving light bands, so the water never sits still.
  ctx.strokeStyle = 'rgba(190, 230, 215, 0.10)';
  ctx.lineWidth = 2;
  const t = world.time;
  for (let i = 0; i < 7; i += 1) {
    const y = ((i * 110 + t * 12) % (FIELD.height + 80)) - 40;
    ctx.beginPath();
    for (let x = -20; x <= FIELD.width + 20; x += 40) {
      const yy = y + Math.sin(x * 0.01 + i * 1.7 + t * 0.6) * 8;
      if (x === -20) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Chart grid: faint latitude and longitude, as on an old map.
  ctx.strokeStyle = PALETTE.chartLine;
  ctx.lineWidth = 1;
  for (let x = 80; x < FIELD.width; x += 80) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, FIELD.height); ctx.stroke();
  }
  for (let y = 80; y < FIELD.height; y += 80) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(FIELD.width, y); ctx.stroke();
  }
  // Dotted trade routes between the harbours.
  ctx.strokeStyle = 'rgba(216, 198, 144, 0.4)';
  ctx.setLineDash([2, 9]);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(PORTS[0].x, PORTS[0].y);
  ctx.quadraticCurveTo(640, 60, PORTS[1].x, PORTS[1].y);
  ctx.moveTo(PORTS[1].x, PORTS[1].y);
  ctx.quadraticCurveTo(980, 420, PORTS[2].x, PORTS[2].y);
  ctx.moveTo(PORTS[2].x, PORTS[2].y);
  ctx.quadraticCurveTo(330, 480, PORTS[0].x, PORTS[0].y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawChartDecor(ctx, world) {
  // Compass rose, bottom-right, turning with nothing but the wind.
  const cx = FIELD.width - 92;
  const cy = FIELD.height - 92;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.chartInk;
  ctx.fillStyle = PALETTE.chartInk;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 8; i += 1) {
    const a = (i * Math.PI) / 4;
    const long = i % 2 === 0;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
    ctx.lineTo(Math.cos(a) * (long ? 52 : 38), Math.sin(a) * (long ? 52 : 38));
    ctx.stroke();
  }
  ctx.font = `bold 13px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('U', 0, -62);
  ctx.fillText('S', 0, 62);
  ctx.fillText('T', 62, 0);
  ctx.fillText('B', -62, 0);
  ctx.restore();
  // Depth soundings, scattered like a surveyor left them.
  ctx.fillStyle = 'rgba(216, 198, 144, 0.5)';
  ctx.font = `italic 12px ${SERIF}`;
  ctx.textAlign = 'left';
  const soundings = [[330, 420, '12'], [540, 210, '18'], [760, 620, '9'], [1120, 430, '21'], [180, 560, '14'], [920, 300, '16']];
  for (const [x, y, n] of soundings) ctx.fillText(n, x, y);
  // A sea serpent doodle, north-east, where the chart warns of monsters.
  ctx.strokeStyle = 'rgba(216, 198, 144, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1150, 60);
  ctx.quadraticCurveTo(1170, 40, 1190, 58);
  ctx.quadraticCurveTo(1210, 76, 1225, 56);
  ctx.stroke();
  ctx.fillStyle = 'rgba(216, 198, 144, 0.55)';
  ctx.font = `italic 13px ${SERIF}`;
  ctx.fillText('hic svnt dracones', 1105, 88);
  // Chart title, top-centre, small and proud.
  ctx.fillStyle = 'rgba(216, 198, 144, 0.65)';
  ctx.font = `italic 15px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText('— PETA LAUTAN SENJA · Anno 1724 —', FIELD.width / 2, 26);
}

function drawIslands(ctx, world) {
  for (const port of PORTS) {
    ctx.save();
    ctx.translate(port.x, port.y);
    // Sand ring, then green, then the little town.
    ctx.fillStyle = '#d9c184';
    ctx.beginPath(); ctx.arc(0, 0, port.radius, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4d7a3a';
    ctx.beginPath(); ctx.arc(0, 0, port.radius - 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d8a44';
    ctx.beginPath(); ctx.arc(-14, -8, port.radius * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(16, 10, port.radius * 0.38, 0, Math.PI * 2); ctx.fill();
    // Palms.
    ctx.strokeStyle = '#2f4d24';
    ctx.lineWidth = 3;
    for (const [px, py] of [[-22, 14], [24, -18], [6, 22]]) {
      ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + 3, py - 14); ctx.stroke();
      ctx.beginPath(); ctx.arc(px + 3, py - 16, 7, 0, Math.PI * 2); ctx.stroke();
    }
    // Harbour buildings and the anchor mark.
    ctx.fillStyle = '#7a4a28';
    ctx.fillRect(-8, -4, 12, 9);
    ctx.fillRect(8, 2, 10, 8);
    ctx.fillStyle = PALETTE.paper;
    ctx.font = `bold 15px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('⚓', 0, -port.radius - 8);
    ctx.font = `bold 14px ${SERIF}`;
    ctx.fillText(port.name, 0, port.radius + 20);
    ctx.restore();
  }
}

function drawReefs(ctx, world) {
  for (const reef of REEFS) {
    ctx.save();
    ctx.translate(reef.x, reef.y);
    ctx.fillStyle = 'rgba(30, 40, 46, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-reef.r * 0.7, reef.r * 0.4);
    ctx.lineTo(-reef.r * 0.3, -reef.r * 0.5);
    ctx.lineTo(0, -reef.r * 0.2);
    ctx.lineTo(reef.r * 0.35, -reef.r * 0.6);
    ctx.lineTo(reef.r * 0.7, reef.r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 240, 230, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(0, 0, reef.r + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(216, 198, 144, 0.7)';
    ctx.font = `11px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText('karang', 0, reef.r + 20);
    ctx.restore();
  }
}

function drawStorm(ctx, world) {
  const storm = world.storm;
  ctx.save();
  ctx.translate(storm.x, storm.y);
  const g = ctx.createRadialGradient(0, 0, 10, 0, 0, storm.radius);
  g.addColorStop(0, 'rgba(16, 20, 36, 0.75)');
  g.addColorStop(0.7, 'rgba(20, 26, 48, 0.45)');
  g.addColorStop(1, 'rgba(20, 26, 48, 0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, storm.radius, 0, Math.PI * 2); ctx.fill();
  // Rain streaks inside the cloud.
  ctx.strokeStyle = 'rgba(180, 200, 220, 0.35)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + world.time * 0.4;
    const r = 20 + ((i * 37) % 110);
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.7;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 4, y + 12); ctx.stroke();
  }
  // Lightning, now and then.
  const flash = Math.sin(world.time * 1.7) > 0.96;
  if (flash) {
    ctx.strokeStyle = 'rgba(240, 230, 140, 0.9)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-10, -40); ctx.lineTo(4, -8); ctx.lineTo(-4, 6); ctx.lineTo(10, 34);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFloaters(ctx, world) {
  for (const floater of world.floaters) {
    const bob = Math.sin(world.time * 2 + floater.id) * 2;
    ctx.save();
    ctx.translate(floater.x, floater.y + bob);
    if (floater.kind === 'chest') {
      ctx.fillStyle = '#6b4426';
      ctx.fillRect(-13, -9, 26, 18);
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(-13, -2, 26, 4);
      ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = '#7a5230';
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4a2f1d';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0, 0, 11, 8, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = PALETTE.paper;
      ctx.font = `bold 11px ${SERIF}`;
      ctx.textAlign = 'center';
      ctx.fillText(CARGO[floater.cargo].icon, 0, 4);
    }
    ctx.restore();
  }
}

// ---- ships ----

function drawShipBody(ctx, ship, def, palette) {
  // Wake first, so the hull sits on top of it.
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.heading);
  const len = def.length;
  const beam = def.beam;
  // Wake: a fading V behind the stern.
  ctx.strokeStyle = PALETTE.wake;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(-len / 2 - 26 - ship.speed * 0.25, -beam * 0.9);
  ctx.moveTo(-len / 2, 0);
  ctx.lineTo(-len / 2 - 26 - ship.speed * 0.25, beam * 0.9);
  ctx.stroke();
  // Hull: a pointed bow, a broad stern, deck planks.
  ctx.fillStyle = palette.hull;
  ctx.beginPath();
  ctx.moveTo(len / 2, 0);
  ctx.quadraticCurveTo(len * 0.28, -beam / 2, -len * 0.32, -beam / 2);
  ctx.quadraticCurveTo(-len / 2, -beam * 0.32, -len / 2, 0);
  ctx.quadraticCurveTo(-len / 2, beam * 0.32, -len * 0.32, beam / 2);
  ctx.quadraticCurveTo(len * 0.28, beam / 2, len / 2, 0);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = palette.deck;
  ctx.beginPath();
  ctx.moveTo(len * 0.42, 0);
  ctx.quadraticCurveTo(len * 0.24, -beam / 2 + 3, -len * 0.3, -beam / 2 + 3);
  ctx.quadraticCurveTo(-len * 0.44, 0, -len * 0.3, beam / 2 - 3);
  ctx.quadraticCurveTo(len * 0.24, beam / 2 - 3, len * 0.42, 0);
  ctx.fill();
  // Gun ports along each side.
  ctx.fillStyle = '#1c1210';
  for (let i = 0; i < 3; i += 1) {
    const gx = -len * 0.2 + i * len * 0.18;
    ctx.fillRect(gx, -beam / 2 + 1, 4, 3);
    ctx.fillRect(gx, beam / 2 - 4, 4, 3);
  }
  // Masts and billowing sails.
  drawSails(ctx, ship, def, palette);
  // Stern castle and the flag at the stern.
  ctx.fillStyle = palette.hull;
  ctx.fillRect(-len / 2 + 2, -beam / 2 + 3, 10, beam - 6);
  const wave = Math.sin(ship.x * 0.05 + ship.y * 0.03) * 2;
  ctx.strokeStyle = '#3a2415';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-len / 2 + 4, -beam / 2 + 2); ctx.lineTo(-len / 2 + 4, -beam / 2 - 12); ctx.stroke();
  ctx.fillStyle = palette.flag;
  ctx.beginPath();
  ctx.moveTo(-len / 2 + 4, -beam / 2 - 12);
  ctx.lineTo(-len / 2 + 18, -beam / 2 - 9 + wave);
  ctx.lineTo(-len / 2 + 4, -beam / 2 - 6);
  ctx.closePath();
  ctx.fill();
  // Muzzle flash.
  if (ship.flash > 0) {
    ctx.fillStyle = `rgba(255, 210, 90, ${ship.flash * 6})`;
    ctx.beginPath(); ctx.arc(len / 2 + 6, 0, 14, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawSails(ctx, ship, def, palette) {
  const len = def.length;
  const billow = 0.25 + Math.min(0.75, ship.speed / 90);
  const masts = [-len * 0.05, len * 0.22];
  for (const mx of masts) {
    ctx.strokeStyle = '#3a2415';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(mx, -def.beam / 2 - 2); ctx.lineTo(mx, def.beam / 2 + 2); ctx.stroke();
  }
  // Two sails, bellied by the wind, shaded on the lee side.
  for (let i = 0; i < 2; i += 1) {
    const mx = masts[i];
    const w = def.beam * (i === 0 ? 1.15 : 0.95);
    const h = len * 0.3;
    const belly = billow * 10;
    ctx.fillStyle = palette.sail;
    ctx.beginPath();
    ctx.moveTo(mx - h / 2, -w / 2);
    ctx.quadraticCurveTo(mx, -w / 2 - belly, mx + h / 2, -w / 2);
    ctx.lineTo(mx + h / 2, w / 2);
    ctx.quadraticCurveTo(mx, w / 2 + belly, mx - h / 2, w / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = palette.sailShade;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(mx - h / 2, 0);
    ctx.quadraticCurveTo(mx, -belly * 0.5, mx + h / 2, 0);
    ctx.stroke();
  }
}

function drawPlayer(ctx, world, ui) {
  const ship = world.player;
  if (world.over) return;
  const def = { length: PLAYER.length, beam: PLAYER.beam };
  const palette = {
    hull: PALETTE.hull, deck: PALETTE.hullLight,
    sail: PALETTE.sail, sailShade: PALETTE.sailShade, flag: PALETTE.red,
  };
  // A faint ring when the ship is docked, and a slow pulse when invulnerable.
  if (world.docked) {
    ctx.strokeStyle = 'rgba(232, 185, 60, 0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(ship.x, ship.y, 52, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  drawShipBody(ctx, ship, def, palette);
  // Name under the stern, small and proud.
  ctx.fillStyle = 'rgba(233, 217, 168, 0.9)';
  ctx.font = `italic 12px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText(PLAYER.name, ship.x, ship.y + 34);
}

function drawEnemies(ctx, world) {
  for (const enemy of world.enemies) {
    const def = ENEMIES[enemy.type];
    const sinking = enemy.hull <= 0;
    const alpha = sinking ? clamp(enemy.sinkTime / 1.6, 0, 1) : 1;
    const yOff = sinking ? (1.6 - enemy.sinkTime) * 14 : 0;
    ctx.save();
    ctx.globalAlpha = alpha;
    const palettes = {
      sloop: { hull: '#3d2b2b', deck: '#5a3d2e', sail: '#d8c690', sailShade: '#a8894f', flag: '#1c1210' },
      galleon: { hull: '#232c3d', deck: '#33405a', sail: '#c9d4e0', sailShade: '#7d8ea3', flag: '#b3372a' },
      ghost: { hull: '#2e4038', deck: '#41584a', sail: '#bfe8d9', sailShade: '#6fae9c', flag: '#bfe8d9' },
    };
    const ghostShip = { ...enemy, y: enemy.y + yOff };
    drawShipBody(ctx, ghostShip, { length: def.length, beam: def.beam }, palettes[enemy.type]);
    ctx.restore();
    // Hull pips above a hurt enemy, so the player can read the fight.
    if (!sinking && enemy.hull < enemy.maxHull) {
      const w = 44;
      const x = enemy.x - w / 2;
      const y = enemy.y - def.beam - 16;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(x - 1, y - 1, w + 2, 7);
      ctx.fillStyle = PALETTE.red;
      ctx.fillRect(x, y, w * (enemy.hull / enemy.maxHull), 5);
    }
    ctx.fillStyle = 'rgba(233, 217, 168, 0.85)';
    ctx.font = `italic 11px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(def.name, enemy.x, enemy.y + def.beam + 16);
  }
}

function drawBalls(ctx, world) {
  for (const ball of world.balls) {
    ctx.fillStyle = '#14100c';
    ctx.beginPath(); ctx.arc(ball.x, ball.y, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 220, 130, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ball.x - ball.vx * 0.03, ball.y - ball.vy * 0.03);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  for (const splash of world.splashes) {
    const t = splash.life / splash.maxLife;
    ctx.strokeStyle = `rgba(220, 240, 230, ${t * 0.8})`;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(splash.x, splash.y, (1 - t) * 16 + 4, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---- the cannon arc: the shot the player is about to take ----

function drawCannonArc(ctx, world) {
  const ship = world.player;
  if (world.over || world.docked) return;
  const aimAngle = Math.atan2(ship.aimY - ship.y, ship.aimX - ship.x);
  const range = PLAYER.range;
  const spread = PLAYER.spread;
  const aimDist = Math.hypot(ship.aimX - ship.x, ship.aimY - ship.y);
  const clamped = Math.min(aimDist, range);
  const tx = ship.x + Math.cos(aimAngle) * clamped;
  const ty = ship.y + Math.sin(aimAngle) * clamped;
  ctx.save();
  // The cone the volley will fan across.
  ctx.fillStyle = PALETTE.arcFill;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.arc(ship.x, ship.y, range, aimAngle - spread / 2, aimAngle + spread / 2);
  ctx.closePath();
  ctx.fill();
  // Dashed edge lines and the range ring.
  ctx.strokeStyle = PALETTE.arc;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(ship.x + Math.cos(aimAngle - spread / 2) * range, ship.y + Math.sin(aimAngle - spread / 2) * range);
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(ship.x + Math.cos(aimAngle + spread / 2) * range, ship.y + Math.sin(aimAngle + spread / 2) * range);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ship.x, ship.y, range, aimAngle - spread / 2, aimAngle + spread / 2);
  ctx.stroke();
  // The centre line and the reticle where the balls will land.
  ctx.setLineDash([3, 7]);
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(tx, ty, 12, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(tx, ty, 3, 0, Math.PI * 2); ctx.fill();
  // Reload: a thin ring around the ship that fills as the guns come ready.
  if (ship.reload > 0) {
    const total = 2.6;
    const ready = 1 - clamp(ship.reload / total, 0, 1);
    ctx.strokeStyle = 'rgba(232, 185, 60, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 44, -Math.PI / 2, -Math.PI / 2 + ready * Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---- the captain's panel and the rest of the HUD ----

function drawHud(ctx, world, ui) {
  const ship = world.player;
  const panel = HUD;
  ctx.save();
  // Parchment panel, top-left: hull, crew, gold, cargo.
  ctx.fillStyle = 'rgba(233, 217, 168, 0.94)';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  roundRect(ctx, panel.panelX, panel.panelY, panel.panelW, panel.panelH, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `bold 16px ${SERIF}`;
  ctx.fillText('⚓ KARANG SENJA', panel.panelX + 12, panel.panelY + 24);
  ctx.font = `13px ${SERIF}`;
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(rankFor(world.plunder).title + '  ·  ' + world.sunk + ' kapal karam', panel.panelX + 12, panel.panelY + 42);
  // Hull bar.
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `bold 13px ${SERIF}`;
  ctx.fillText('Lambung', panel.panelX + 12, panel.panelY + 66);
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(panel.panelX + 78, panel.panelY + 55, 160, 12);
  ctx.fillStyle = ship.hull > 35 ? '#4d7a3a' : PALETTE.red;
  ctx.fillRect(panel.panelX + 78, panel.panelY + 55, 160 * clamp(ship.hull / ship.maxHull, 0, 1), 12);
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `11px ${SANS}`;
  ctx.fillText(`${Math.ceil(ship.hull)} / ${ship.maxHull}`, panel.panelX + 82, panel.panelY + 65);
  // Crew, gold, cargo.
  const rows = [
    [`Awak`, `${ship.crew} orang`],
    [`Emas`, `${ship.gold}  (jarahan ${world.plunder})`],
    [`${CARGO.rum.icon} Rum`, `${ship.cargo.rum || 0}`],
    [`${CARGO.rempah.icon} Rempah`, `${ship.cargo.rempah || 0}`],
    [`${CARGO.sutra.icon} Sutra`, `${ship.cargo.sutra || 0}`],
  ];
  ctx.font = `13px ${SERIF}`;
  let y = panel.panelY + 88;
  for (const [label, value] of rows) {
    ctx.fillStyle = PALETTE.ink;
    ctx.fillText(label, panel.panelX + 12, y);
    ctx.textAlign = 'right';
    ctx.fillText(value, panel.panelX + panel.panelW - 12, y);
    ctx.textAlign = 'left';
    y += 19;
  }
  const tons = cargoWeight(ship.cargo);
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `italic 12px ${SERIF}`;
  ctx.fillText(`Muatan ${tons} ton — makin berat, makin lambat.`, panel.panelX + 12, y + 2);
  // Wind compass, top-right: arrow, knots, and the point of sail.
  const cx = FIELD.width - 90;
  const cy = 62;
  ctx.fillStyle = 'rgba(233, 217, 168, 0.94)';
  ctx.strokeStyle = PALETTE.ink;
  roundRect(ctx, cx - 76, cy - 48, 152, 96, 8);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(cx, cy - 2);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = PALETTE.red;
  ctx.beginPath();
  ctx.moveTo(Math.cos(world.wind.direction) * 22, Math.sin(world.wind.direction) * 22);
  const side = world.wind.direction + Math.PI / 2;
  ctx.lineTo(Math.cos(side) * 5, Math.sin(side) * 5);
  ctx.lineTo(-Math.cos(world.wind.direction) * 8, -Math.sin(world.wind.direction) * 8);
  ctx.lineTo(-Math.cos(side) * 5, -Math.sin(side) * 5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `bold 13px ${SERIF}`;
  ctx.textAlign = 'center';
  ctx.fillText(`Angin ${Math.round(world.wind.knots)} knot`, cx, cy + 40);
  ctx.font = `12px ${SERIF}`;
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(compassName(world.wind.direction), cx, cy - 30);
  // Sail state and speed, bottom-left.
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(233, 217, 168, 0.9)';
  ctx.font = `13px ${SERIF}`;
  const knots = (ship.speed * 0.12).toFixed(1);
  const sailText = ['Layar digulung', 'Setengah layar', 'Layar penuh'][ship.sail];
  ctx.fillText(`⛵ ${sailText} · ${knots} knot`, 16, FIELD.height - 44);
  ctx.fillStyle = 'rgba(233, 217, 168, 0.65)';
  ctx.font = `12px ${SERIF}`;
  ctx.fillText('W/S layar · A/D kemudi · Klik/Spasi meriam · E berlabuh · P jeda · M suara', 16, FIELD.height - 24);
  // Dock hint when a harbour is near.
  const port = nearestPort(world, 110);
  if (port && !world.docked && ui.screen === 'play') {
    ctx.fillStyle = 'rgba(20, 16, 10, 0.75)';
    roundRect(ctx, FIELD.width / 2 - 170, FIELD.height - 66, 340, 34, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 14px ${SERIF}`;
    ctx.textAlign = 'center';
    ctx.fillText(`Tekan E untuk berlabuh di ${port.name}`, FIELD.width / 2, FIELD.height - 44);
  }
  ctx.restore();
}

function drawMessages(ctx, world) {
  const now = world.time;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.font = `13px ${SERIF}`;
  let y = HUD.panelY + HUD.panelH + 22;
  const recent = world.messages.filter((m) => now - m.at < 6).slice(-4);
  for (const m of recent) {
    const alpha = clamp((6 - (now - m.at)) / 2, 0.35, 1);
    ctx.fillStyle = m.kind === 'gold' ? `rgba(232, 185, 60, ${alpha})`
      : m.kind === 'warn' ? `rgba(255, 120, 90, ${alpha})`
      : `rgba(233, 217, 168, ${alpha})`;
    ctx.fillText(m.text, HUD.panelX + 2, y);
    y += 19;
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- screens ----

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(10, 14, 24, ${alpha})`;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawTitle(ctx, world, ui) {
  dim(ctx, 0.45);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `bold 64px ${SERIF}`;
  ctx.fillText('SENJA CORSAIR', FIELD.width / 2, 210);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `italic 24px ${SERIF}`;
  ctx.fillText('Bajak Laut Nusantara — peta, angin, dan meriam', FIELD.width / 2, 250);
  ctx.fillStyle = 'rgba(233, 217, 168, 0.92)';
  ctx.font = `16px ${SERIF}`;
  const lines = [
    'Berlayarlah mengikuti angin: layar penuh saat angin di belakang,',
    'merangkak saat melawan angin. Tenggelamkan kapal musuh, pungut',
    'muatannya, dan jual di pelabuhan — makin berat muatan, makin lambat kapal.',
    '',
    'W / S — layar   ·   A / D — kemudi   ·   Mouse — arah meriam   ·   Klik / Spasi — tembak',
    'E — berlabuh di pelabuhan   ·   P — jeda   ·   M — suara',
  ];
  let y = 310;
  for (const line of lines) {
    ctx.fillText(line, FIELD.width / 2, y);
    y += 26;
  }
  const pulse = 0.7 + Math.sin(world.time * 3) * 0.3;
  ctx.fillStyle = `rgba(232, 185, 60, ${pulse})`;
  ctx.font = `bold 22px ${SERIF}`;
  ctx.fillText('— KLIK UNTUK BERLAYAR —', FIELD.width / 2, 520);
  ctx.restore();
}

function drawDock(ctx, world, ui) {
  const ship = world.player;
  const port = world.docked;
  if (!port) return;
  dim(ctx, 0.5);
  ctx.save();
  const x = FIELD.width / 2 - 210;
  const y = 120;
  const w = 420;
  const h = 330;
  ctx.fillStyle = 'rgba(233, 217, 168, 0.97)';
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.textAlign = 'center';
  ctx.font = `bold 24px ${SERIF}`;
  ctx.fillText(`⚓ ${port.name}`, FIELD.width / 2, y + 38);
  ctx.font = `italic 14px ${SERIF}`;
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.fillText(port.blurb, FIELD.width / 2, y + 60);
  // Price board.
  ctx.textAlign = 'left';
  ctx.font = `15px ${SERIF}`;
  ctx.fillStyle = PALETTE.ink;
  let rowY = y + 96;
  ctx.fillText('Harga beli di sini (per peti):', x + 22, rowY);
  rowY += 26;
  for (const key of Object.keys(CARGO)) {
    const price = Math.round(CARGO[key].base * port.price[key]);
    const held = ship.cargo[key] || 0;
    ctx.fillText(`${CARGO[key].icon} ${CARGO[key].name}`, x + 22, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(`${held} peti × ${price} emas`, x + w - 22, rowY);
    ctx.textAlign = 'left';
    rowY += 24;
  }
  ctx.fillStyle = PALETTE.inkSoft;
  ctx.font = `italic 13px ${SERIF}`;
  ctx.fillText(`Muatanmu di sini bernilai ${cargoValue(ship.cargo, port.price)} emas.`, x + 22, rowY + 4);
  ctx.fillText(`Emas: ${ship.gold} · Awak: ${ship.crew} · Lambung: ${Math.ceil(ship.hull)}/${ship.maxHull}`, x + 22, rowY + 24);
  // Buttons.
  ctx.textAlign = 'center';
  for (const button of dockButtons()) {
    ctx.fillStyle = '#2b1d0e';
    roundRect(ctx, button.x, button.y, button.w, button.h, 6);
    ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 15px ${SERIF}`;
    ctx.fillText(button.label, button.x + button.w / 2, button.y + 26);
  }
  ctx.restore();
}

function drawPaused(ctx, world, ui) {
  dim(ctx, 0.55);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `bold 44px ${SERIF}`;
  ctx.fillText('JEDA', FIELD.width / 2, FIELD.height / 2 - 10);
  ctx.font = `17px ${SERIF}`;
  ctx.fillStyle = 'rgba(233, 217, 168, 0.9)';
  ctx.fillText('Tekan P untuk melanjutkan pelayaran', FIELD.width / 2, FIELD.height / 2 + 30);
  ctx.restore();
}

function drawGameOver(ctx, world, ui) {
  dim(ctx, 0.6);
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.paper;
  ctx.font = `bold 48px ${SERIF}`;
  ctx.fillText('KAPAL KARAM', FIELD.width / 2, 220);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `italic 22px ${SERIF}`;
  ctx.fillText(world.overReason, FIELD.width / 2, 258);
  ctx.fillStyle = 'rgba(233, 217, 168, 0.95)';
  ctx.font = `18px ${SERIF}`;
  const lines = [
    `Jarahan: ${world.plunder} emas  ·  Kapal ditenggelamkan: ${world.sunk}`,
    `Pangkat akhir: ${rankFor(world.plunder).title}`,
    '',
    'Tekan R untuk berlayar lagi',
  ];
  let y = 320;
  for (const line of lines) {
    ctx.fillText(line, FIELD.width / 2, y);
    y += 30;
  }
  ctx.restore();
}
