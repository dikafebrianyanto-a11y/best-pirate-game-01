// Senja Corsair — every tuning number, colour and name in one place.
// The playfield is a fixed 1280x720 logical sea; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

// Fixed simulation step: 60 updates a second whatever the display's rate.
export const STEP = 1 / 60;

// Parchment-chart palette: deep chartreuse sea, ink lines, sun-faded paper.
export const PALETTE = {
  seaDeep: '#0e3a4a',
  sea: '#155e6b',
  seaLight: '#1d7d84',
  seaFoam: '#bfe8d9',
  chartLine: 'rgba(214, 196, 150, 0.16)',
  chartInk: '#d8c690',
  paper: '#e9d9a8',
  paperDark: '#c9ad6d',
  ink: '#2b1d0e',
  inkSoft: '#5a4630',
  red: '#b3372a',
  gold: '#e8b93c',
  goldDark: '#9a7414',
  hull: '#4a2f1d',
  hullLight: '#6b4426',
  sail: '#efe3c0',
  sailShade: '#cbb37e',
  enemySail: '#3d2b2b',
  enemySailShade: '#241a1a',
  galleonSail: '#1f2a3d',
  wake: 'rgba(220, 240, 230, 0.55)',
  arc: 'rgba(232, 185, 60, 0.9)',
  arcFill: 'rgba(232, 185, 60, 0.10)',
  storm: 'rgba(20, 24, 40, 0.55)',
  blood: '#8c1f16',
};

export const WIND = {
  // Knots. A fresh breeze that never dies to nothing and never becomes a gale.
  minKnots: 4,
  maxKnots: 14,
  // How fast the wind veers, radians per second, before the gust noise.
  veer: 0.012,
  gust: 0.35,
};

export const PLAYER = {
  name: 'Karang Senja',
  length: 64,
  beam: 22,
  maxHull: 100,
  // Sails: 0 furled, 1 half, 2 full. W/S steps through them.
  sailSpeeds: [0, 46, 92],
  // Rudder: radians per second at full sail.
  turnRate: 1.15,
  // Broadside: balls a volley, spread, range, reload.
  guns: 6,
  spread: 0.34,
  range: 330,
  ballSpeed: 460,
  ballDamage: 9,
  reloadBase: 2.6,
  // Crew cuts the reload: each hand aboard past the first six shaves a little.
  reloadPerCrew: 0.055,
  minReload: 1.15,
  // Hull slowly knits itself while the crew is large enough to spare hands.
  repairPerCrew: 0.35,
  repairCrew: 10,
  startCrew: 12,
  startGold: 40,
  startCargo: { rum: 2, rempah: 1, sutra: 0 },
};

// A hand costs gold to hire, eats wages, and earns its keep in reload and repair.
export const CREW = {
  hireCost: 12,
  max: 30,
  min: 4,
  // Gold a hand takes at each port call; a short crew mutinies on morale instead.
  wage: 2,
};

export const CARGO = {
  rum: { name: 'Rum', weight: 2, base: 9, icon: '◉' },
  rempah: { name: 'Rempah', weight: 1, base: 16, icon: '✦' },
  sutra: { name: 'Sutra', weight: 1, base: 26, icon: '❖' },
};

// Every extra ton of cargo drags the hull: slower, and slower to answer the helm.
export const BURDEN = { speedPerTon: 2.4, turnPerTon: 0.02, maxSpeedPenalty: 34 };

export const ENEMIES = {
  sloop: {
    name: 'Sloop Penjaga',
    length: 46, beam: 16, maxHull: 34, guns: 2,
    sailSpeed: 78, turnRate: 1.5, range: 250, reload: 3.4,
    ballDamage: 6, gold: 26, cargo: { rum: 1, rempah: 1, sutra: 0 },
    sail: 'enemySail', chase: 520, fleeHull: 10,
  },
  galleon: {
    name: 'Galleon Mahkota',
    length: 78, beam: 28, maxHull: 95, guns: 8,
    sailSpeed: 58, turnRate: 0.8, range: 300, reload: 4.2,
    ballDamage: 8, gold: 70, cargo: { rum: 2, rempah: 2, sutra: 1 },
    sail: 'galleonSail', chase: 640, fleeHull: 22,
  },
  ghost: {
    name: 'Kapal Hantu',
    length: 58, beam: 20, maxHull: 55, guns: 4,
    sailSpeed: 96, turnRate: 1.3, range: 280, reload: 3.0,
    ballDamage: 7, gold: 55, cargo: { rum: 0, rempah: 1, sutra: 2 },
    sail: 'ghostSail', chase: 720, fleeHull: 0,
  },
};

// The chart's three harbours. Prices are a multiplier on the cargo base price.
export const PORTS = [
  {
    id: 'karang', name: 'Pulau Karang', x: 210, y: 150, radius: 58,
    price: { rum: 1.0, rempah: 1.35, sutra: 0.9 },
    blurb: 'Rum laku keras di karang ini.',
  },
  {
    id: 'rempah', name: 'Pulau Rempah', x: 1075, y: 205, radius: 62,
    price: { rum: 1.25, rempah: 0.8, sutra: 1.15 },
    blurb: 'Rempah murah di sumbernya.',
  },
  {
    id: 'tengkorak', name: 'Pulau Tengkorak', x: 640, y: 585, radius: 66,
    price: { rum: 0.9, rempah: 1.2, sutra: 1.5 },
    blurb: 'Sutra dibayar mahal — tanpa banyak tanya.',
  },
];

export const REEFS = [
  { x: 430, y: 300, r: 42 },
  { x: 860, y: 470, r: 48 },
  { x: 980, y: 90, r: 34 },
];

export const PICKUPS = {
  barrelInterval: 7,
  chestInterval: 26,
  wreckGold: [18, 42],
  chestGold: [45, 90],
};

// Waves: the sea sends a new sail every so often, faster as the plunder grows.
export const WAVES = {
  firstAt: 14,
  interval: 24,
  intervalMin: 13,
  // After this much plunder, galleons and then ghost ships join the hunt.
  galleonAt: 150,
  ghostAt: 320,
};

export const STORM = {
  radius: 150,
  drift: 14,
  // Hull chewed per second inside the cloud, and the gust it adds to the wind.
  damage: 3.5,
  gust: 9,
};

// Plunder ranks, by gold taken in total. The last one is the game's quiet victory.
export const RANKS = [
  { gold: 0, title: 'Anak Buah' },
  { gold: 80, title: 'Kelasi' },
  { gold: 200, title: 'Juru Mudi' },
  { gold: 380, title: 'Kapten' },
  { gold: 600, title: 'Bajak Laut' },
  { gold: 900, title: 'Legenda Senja' },
];

export const HUD = {
  panelX: 14,
  panelY: 14,
  panelW: 252,
  panelH: 196,
};

export const SHOT = {
  // Seconds each staged screenshot scene plays forward before the frame is taken.
  sail: 9,
  battle: 16,
  port: 12,
  storm: 14,
};
