// ARUS SEMBILAN tuning: every number that shapes the drift, in one place.
// The logical frame is 1280x480: a flight view on the left, the star chart
// and discovery log stacked on the right, so one screenshot shows the ship,
// the map, the resources and the log together.

export const VIEW = { width: 1280, height: 480, flightW: 796, panelX: 800, panelW: 480 };

/** Fixed simulation step: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** The charted space: home beacon near the west edge, three rings eastward. */
export const WORLD = { width: 4400, height: 2600, homeX: 520, homeY: 1300 };

export const SHIP = {
  thrustAccel: 118,        // units/s^2 at full burn
  boostAccel: 185,         // Shift: full burn, thirstier
  turnRate: 3.4,           // rad/s
  maxSpeed: 235,           // soft cap: drag grows past cruise speed
  cruiseSpeed: 152,
  drag: 0.06,              // gentle space drag so drift stays controllable
  radius: 16,
  brakeAccel: 120,
};

export const FUEL = {
  max: 100,
  burnPerSec: 2.7,         // at normal thrust
  boostBurnPerSec: 5.0,
  lowAt: 25,               // HUD turns amber and the alarm sounds
  cacheSmall: 30,
  cacheLarge: 50,
};

export const HULL = { max: 100, asteroidPerSec: 7, nebulaPerSec: 2.2, shieldFactor: 0.45 };

export const SOL = { secondsPerSol: 12, limit: 30 };

export const SCAN = { radius: 185, upgradedRadius: 330, pulseSeconds: 1.25 };

export const WIN = { chartedNeeded: 7, sitesTotal: 12 };

export const GRAVITY = { range: 300, strength: 26000, assistBonus: 25 };

export const SCORE = { perSite: 100, perData: 40, perFuelLeft: 2, perSolLeft: 6 };

export const PALETTE = {
  space: '#070b18',
  spaceDeep: '#04060f',
  panel: '#0d1526',
  panelEdge: '#24406b',
  ink: '#eaf2ff',
  muted: '#8fa8c8',
  cyan: '#4fe3ff',
  amber: '#ffb84f',
  red: '#ff6b5e',
  green: '#6bffb0',
  violet: '#b48cff',
  gold: '#ffd76b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'arus-sembilan.best';
