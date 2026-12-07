// The Ninth Drift itself: twelve named systems in three rings around the home
// beacon, each with its own planet face, site and discovery. Layout jitter is
// seeded, so a seed charts one fixed, learnable map.
import { FUEL, HULL, WORLD } from './config.js';

/** The twelve systems, west to east. Ring 1 teaches, ring 2 changes the route, ring 3 pays x3. */
const SYSTEM_TABLE = [
  { name: 'Kala Reef', site: 'Ice Crater Survey', ring: 1, angle: -0.55, dist: 1050, kind: 'ice', data: 1, effect: 'data', hue: 199, planetR: 46 },
  { name: 'Bintik', site: 'Rust Dunes', ring: 1, angle: 0.12, dist: 980, kind: 'rust', data: 1, effect: 'data', hue: 18, planetR: 40 },
  { name: 'Lorong Kecil', site: 'Listening Post', ring: 1, angle: 0.78, dist: 1100, kind: 'gas', data: 1, effect: 'reveal', hue: 265, planetR: 52 },
  { name: 'Sabuk Pagi', site: 'Ore Vein', ring: 1, angle: -1.25, dist: 1020, kind: 'belt', data: 1, effect: 'repair', hue: 42, planetR: 34 },
  { name: 'Nusa Metana', site: 'Methane Sea', ring: 2, angle: -0.32, dist: 2000, kind: 'methane', data: 2, effect: 'cache', hue: 168, planetR: 58 },
  { name: 'Hutan Kristal', site: 'Crystal Forest', ring: 2, angle: 0.42, dist: 2980, kind: 'crystal', data: 2, effect: 'salvage', hue: 288, planetR: 50 },
  { name: 'Stasiun Senyap', site: 'Derelict Station', ring: 2, angle: 1.05, dist: 1960, kind: 'station', data: 2, effect: 'salvage', hue: 210, planetR: 30 },
  { name: 'Nebula Tirai', site: 'Veil Beacon', ring: 2, angle: -1.02, dist: 2120, kind: 'nebula', data: 2, effect: 'shortcut', hue: 320, planetR: 66 },
  { name: 'Jantung Arus', site: 'Storm Heart', ring: 3, angle: -0.18, dist: 2980, kind: 'storm', data: 3, effect: 'data', hue: 36, planetR: 72 },
  { name: 'Kubur Kapal', site: 'Ship Graveyard', ring: 3, angle: 0.55, dist: 3080, kind: 'wreck', data: 3, effect: 'salvage', hue: 190, planetR: 44 },
  { name: 'Sumur Gelap', site: 'Dark Well', ring: 3, angle: 1.18, dist: 2920, kind: 'dark', data: 2, effect: 'cache', hue: 240, planetR: 54 },
  { name: 'Ujung Sembilan', site: 'The Ninth Edge', ring: 3, angle: -0.95, dist: 3180, kind: 'ringed', data: 4, effect: 'data', hue: 150, planetR: 62 },
];

/** Hazard fields that make the direct line a decision, not a default. */
const HAZARD_TABLE = [
  { kind: 'asteroid', angle: -0.7, dist: 1520, radius: 260 },
  { kind: 'nebula', angle: -1.02, dist: 2120, radius: 300 },
  { kind: 'asteroid', angle: 0.72, dist: 2550, radius: 290 },
  { kind: 'nebula', angle: 0.05, dist: 2720, radius: 320 },
  { kind: 'asteroid', angle: -0.45, dist: 3350, radius: 270 },
];

/** Place one system: ring distance and bearing from home, with seeded jitter. */
function placeSystem(row, index, random) {
  const angle = row.angle + random.range(-0.07, 0.07);
  const dist = row.dist + random.range(-70, 70);
  const x = WORLD.homeX + Math.cos(angle) * dist;
  const y = WORLD.homeY + Math.sin(angle) * dist * 0.42;
  return {
    id: index,
    name: row.name,
    site: row.site,
    ring: row.ring,
    kind: row.kind,
    data: row.data,
    effect: row.effect,
    hue: row.hue,
    planetR: row.planetR,
    x: Math.max(140, Math.min(WORLD.width - 140, x)),
    y: Math.max(140, Math.min(WORLD.height - 140, y)),
    charted: false,
    revealed: row.ring === 1,
    seedPhase: random.range(0, Math.PI * 2),
    craters: Array.from({ length: 7 }, () => ({
      dx: random.range(-0.6, 0.6), dy: random.range(-0.6, 0.6), r: random.range(0.08, 0.22),
    })),
    continents: Array.from({ length: 5 }, () => ({
      dx: random.range(-0.55, 0.55), dy: random.range(-0.55, 0.55),
      rx: random.range(0.18, 0.4), ry: random.range(0.1, 0.24), rot: random.range(0, Math.PI),
    })),
  };
}

/** Build the whole charted space for one seed. */
export function createWorld(random) {
  const systems = SYSTEM_TABLE.map((row, i) => placeSystem(row, i, random));
  const hazards = HAZARD_TABLE.map((row) => ({
    kind: row.kind,
    x: WORLD.homeX + Math.cos(row.angle) * row.dist,
    y: WORLD.homeY + Math.sin(row.angle) * row.dist * 0.42,
    radius: row.radius,
    seedPhase: random.range(0, Math.PI * 2),
    rocks: Array.from({ length: 26 }, () => ({
      dx: random.range(-0.9, 0.9), dy: random.range(-0.9, 0.9),
      r: random.range(3, 11), spin: random.range(0, Math.PI * 2),
    })),
  }));
  const stars = Array.from({ length: 700 }, () => ({
    x: random.range(0, WORLD.width), y: random.range(0, WORLD.height),
    r: random.range(0.6, 2.1), tw: random.range(0, Math.PI * 2),
  }));
  const nebulae = Array.from({ length: 4 }, (_, i) => ({
    x: random.range(0, WORLD.width), y: random.range(0, WORLD.height),
    r: random.range(500, 900), hue: [265, 190, 320, 150][i % 4],
  }));
  return { systems, hazards, stars, nebulae, home: { x: WORLD.homeX, y: WORLD.homeY } };
}

/** Fresh run state: the survey ship Arus-9 undocked at the home beacon. */
export function createState(world) {
  return {
    world,
    time: 0,
    mode: 'flight',
    ship: {
      x: world.home.x, y: world.home.y, vx: 0, vy: 0, angle: 0,
      fuel: FUEL.max, fuelMax: FUEL.max, hull: HULL.max, thrusting: false, boosting: false,
      trail: [],
    },
    sol: 0,
    charted: 0,
    dataCores: 0,
    discoveries: 0,
    cargo: 0,
    credits: 0,
    bankedLifetime: 0,
    relics: 0,
    assists: 0,
    upgrades: { scanner: false, thruster: false, shield: false, tank: false, shortcut: false },
    routeMode: 'cruise',
    caches: [],
    log: [{ sol: 0, title: 'Undocked', text: 'Arus-9 leaves the home beacon. Chart 7 sites, bank salvage, come home.' }],
    targetId: 0,
    scan: null,
    card: null,
    banner: null,
    surface: null,
    surfaceSystem: null,
    shopOpen: false,
    outcome: null,
    strandedFor: 0,
    lastAssistAt: -99,
    message: '',
    messageUntil: 0,
  };
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

/** The nearest system to a point, with its distance. */
export function nearestSystem(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const s of state.world.systems) {
    const d = dist(x, y, s.x, s.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  return { system: best, distance: bestD };
}
