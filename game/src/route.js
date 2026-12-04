// Route planning: the chart answers "what will this leg cost, and can I still
// get home?" before the pilot commits. Fuel and sols turn distance into a call.
import { FUEL, SOL } from './config.js';
import { dist } from './world.js';

/**
 * Honest leg estimate from the flight model: a burn to cruise, a coast, a
 * braking burn. The Veil shortcut halves legs that start or end at the beacon.
 */
export function estimateLeg(state, fromX, fromY, toX, toY) {
  const d = dist(fromX, fromY, toX, toY);
  const burnMul = state.upgrades.thruster ? 0.8 : 1;
  let fuel = (3.5 + d * 0.016) * burnMul;
  const seconds = 7 + d / 128;
  const veil = state.world.systems.find((s) => s.effect === 'shortcut');
  if (state.upgrades.shortcut && veil) {
    const nearVeil = dist(fromX, fromY, veil.x, veil.y) < 240 || dist(toX, toY, veil.x, veil.y) < 240;
    if (nearVeil) fuel *= 0.55;
  }
  return { distance: d, fuel, sols: seconds / SOL.secondsPerSol, seconds };
}

/** Full route read for the selected target: leg cost plus the way home. */
export function planRoute(state, target) {
  const ship = state.ship;
  const leg = estimateLeg(state, ship.x, ship.y, target.x, target.y);
  const home = estimateLeg(state, target.x, target.y, state.world.home.x, state.world.home.y);
  const fuelAfter = ship.fuel - leg.fuel;
  const canReturn = fuelAfter >= home.fuel;
  const solsLeft = SOL.limit - state.sol;
  const timeOk = leg.sols + home.sols <= solsLeft;
  let verdict = 'SAFE RETURN';
  if (!canReturn && fuelAfter < 0) verdict = 'CANNOT REACH';
  else if (!canReturn) verdict = 'NO WAY HOME';
  else if (!timeOk) verdict = 'SOL CLOCK TIGHT';
  else if (fuelAfter - home.fuel < 12) verdict = 'TIGHT RETURN';
  return { leg, home, fuelAfter, canReturn, timeOk, verdict };
}

/** Fuel a prudent pilot keeps in hand to reach home from a point. */
export function returnReserve(state, x, y) {
  return estimateLeg(state, x, y, state.world.home.x, state.world.home.y).fuel;
}

/** Nearest revealed fuel cache to a point, or null. */
export function nearestCache(state, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const c of state.caches) {
    if (c.used) continue;
    const d = dist(x, y, c.x, c.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best ? { cache: best, distance: bestD } : null;
}

/** Is the ship stranded: no fuel, barely moving, and no cache in drift reach? */
export function isStranded(state) {
  const ship = state.ship;
  if (ship.fuel > 0.5) return false;
  if (Math.hypot(ship.vx, ship.vy) > 26) return false;
  const homeD = dist(ship.x, ship.y, state.world.home.x, state.world.home.y);
  if (homeD < 200) return false;
  const cache = nearestCache(state, ship.x, ship.y);
  if (cache && cache.distance < 220) return false;
  return true;
}

export { FUEL };
