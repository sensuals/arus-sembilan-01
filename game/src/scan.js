// Scanning: the verb that turns flying into exploring. Aim the cone at a
// site, hold the pulse while progress climbs, and the site answers with a
// discovery card and a salvage yield. Empty space answers honestly too.
import { SCAN } from './config.js';
import { applyDiscovery } from './discoveries.js';
import { dist } from './world.js';

/** Current scan reach, wider after the crystal scanner refit. */
export function scanRadius(state) {
  return state.upgrades.scanner ? SCAN.upgradedRadius : SCAN.radius;
}

/** Seconds a scan takes, faster with the crystal scanner. */
export function scanSeconds(state) {
  return state.upgrades.scanner ? SCAN.upgradedSeconds : SCAN.pulseSeconds;
}

/** Angle between the ship nose and a point, 0..PI. */
export function angleTo(state, x, y) {
  const ship = state.ship;
  let diff = Math.atan2(y - ship.y, x - ship.x) - ship.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff);
}

/**
 * The uncharted system the scan cone can answer: in reach and inside the
 * cone, or close enough that any heading works. Nearest first, or null.
 */
export function scanTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const s of state.world.systems) {
    if (s.charted) continue;
    const d = dist(ship.x, ship.y, s.x, s.y);
    if (d >= scanRadius(state) + s.planetR) continue;
    if (d > s.planetR + 60 && angleTo(state, s.x, s.y) > SCAN.coneRad) continue;
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Start a scan pulse. Returns 'started', 'busy', or 'empty' (nothing answers). */
export function beginScan(state) {
  if (state.scan) return 'busy';
  const target = scanTarget(state);
  state.scan = { t: 0, duration: scanSeconds(state), targetId: target ? target.id : -1, x: state.ship.x, y: state.ship.y };
  return target ? 'started' : 'empty';
}

/** Scan completion fraction 0..1 for the HUD and cone, or 0 when idle. */
export function scanProgress(state) {
  if (!state.scan) return 0;
  return Math.min(1, state.scan.t / state.scan.duration);
}

/**
 * Advance the pulse. When it completes on a target, the discovery lands and
 * its card is returned; an empty pulse returns the honest no-signal card.
 */
export function stepScan(state, dt) {
  if (!state.scan) return null;
  state.scan.t += dt;
  state.scan.x = state.ship.x;
  state.scan.y = state.ship.y;
  if (state.scan.t < state.scan.duration) return null;
  const targetId = state.scan.targetId;
  state.scan = null;
  if (targetId < 0) {
    return { title: 'No signal', found: 'The pulse comes back empty.', change: 'Aim the cone at a planet or site, then scan again.', systemName: '', site: '', data: 0, empty: true };
  }
  const system = state.world.systems[targetId];
  if (system.charted) return null;
  return applyDiscovery(state, system);
}
