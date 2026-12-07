// Route planning: the chart prices two ways to fly each leg before the
// pilot commits. CRUISE is cheap and slow, BURN is fast and thirsty; both
// cards show the full consequence and say HOME OK or NO RETURN in words.
import { FUEL, ROUTE_MODES, SOL } from './config.js';
import { ringMult, scanYield } from './economy.js';
import { legRisk } from './hazards.js';
import { dist } from './world.js';

/**
 * Honest leg estimate from the flight model: a burn to cruise, a coast, a
 * braking burn. The Veil lane cuts fuel 20% on legs touching the beacon.
 */
export function estimateLeg(state, fromX, fromY, toX, toY, mode = 'cruise') {
  const d = dist(fromX, fromY, toX, toY);
  const burnMul = state.upgrades.thruster ? 0.8 : 1;
  const m = ROUTE_MODES[mode] ?? ROUTE_MODES.cruise;
  let fuel = (3.5 + d * 0.016) * burnMul * m.fuelMul;
  const seconds = (7 + d / 128) * m.solMul;
  const veil = state.world.systems.find((s) => s.effect === 'shortcut');
  if (state.upgrades.shortcut && veil) {
    const nearVeil = dist(fromX, fromY, veil.x, veil.y) < 240 || dist(toX, toY, veil.x, veil.y) < 240;
    if (nearVeil) fuel *= 0.8;
  }
  return { distance: d, fuel, sols: seconds / SOL.secondsPerSol, seconds };
}

/** One route option with its full consequence card. */
function optionFor(state, target, mode) {
  const ship = state.ship;
  const leg = estimateLeg(state, ship.x, ship.y, target.x, target.y, mode);
  const home = estimateLeg(state, target.x, target.y, state.world.home.x, state.world.home.y, mode);
  const fuelAfterLeg = ship.fuel - leg.fuel;
  const fuelAfterHome = fuelAfterLeg - home.fuel;
  const solsLeft = SOL.limit - state.sol;
  const timeOk = leg.sols + home.sols <= solsLeft;
  let verdict = 'HOME OK';
  if (fuelAfterLeg < 0) verdict = 'CANNOT REACH';
  else if (fuelAfterHome < 0) verdict = 'NO RETURN';
  else if (!timeOk) verdict = 'SOL CLOCK TIGHT';
  else if (fuelAfterHome < 12) verdict = 'TIGHT RETURN';
  return {
    mode,
    leg,
    home,
    fuelAfterLeg,
    fuelAfterHome,
    canReturn: fuelAfterHome >= 0,
    timeOk,
    verdict,
    risk: legRisk(state, ship.x, ship.y, target.x, target.y),
    yieldSalvage: target.charted ? 0 : scanYield(target),
    ringMult: ringMult(target.ring),
    data: target.charted ? 0 : target.data,
  };
}

/** Full route read: both options plus the selected one for legacy callers. */
export function planRoute(state, target) {
  const options = [optionFor(state, target, 'cruise'), optionFor(state, target, 'burn')];
  const selected = options.find((o) => o.mode === state.routeMode) ?? options[0];
  return {
    options,
    selected,
    leg: selected.leg,
    home: selected.home,
    fuelAfter: selected.fuelAfterLeg,
    canReturn: selected.canReturn,
    timeOk: selected.timeOk,
    verdict: selected.verdict === 'HOME OK' ? 'SAFE RETURN' : selected.verdict,
  };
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
