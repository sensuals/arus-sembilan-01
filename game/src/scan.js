// Scanning: the verb that turns flying into exploring. A pulse goes out, the
// site answers with a discovery card, and empty space answers honestly too.
import { SCAN } from './config.js';
import { applyDiscovery } from './discoveries.js';
import { dist } from './world.js';

/** Current scan reach, wider after the crystal scanner upgrade. */
export function scanRadius(state) {
  return state.upgrades.scanner ? SCAN.upgradedRadius : SCAN.radius;
}

/** The uncharted system in scan reach, nearest first, or null. */
export function scanTarget(state) {
  const ship = state.ship;
  let best = null;
  let bestD = Infinity;
  for (const s of state.world.systems) {
    if (s.charted) continue;
    const d = dist(ship.x, ship.y, s.x, s.y);
    if (d < scanRadius(state) + s.planetR && d < bestD) { bestD = d; best = s; }
  }
  return best;
}

/** Start a scan pulse. Returns 'started', 'busy', or 'empty' (nothing answers). */
export function beginScan(state) {
  if (state.scan) return 'busy';
  const target = scanTarget(state);
  state.scan = { t: 0, targetId: target ? target.id : -1, x: state.ship.x, y: state.ship.y };
  return target ? 'started' : 'empty';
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
  if (state.scan.t < SCAN.pulseSeconds) return null;
  const targetId = state.scan.targetId;
  state.scan = null;
  if (targetId < 0) {
    return { title: 'No signal', found: 'The pulse comes back empty.', change: 'Fly closer to a planet or site, then scan again.', systemName: '', site: '', data: 0, empty: true };
  }
  const system = state.world.systems[targetId];
  if (system.charted) return null;
  return applyDiscovery(state, system);
}
