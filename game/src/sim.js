// One step of the whole game: ship, hazards, scan, caches, sol clock and the
// win/lose verdicts. Pure logic with no DOM, so Node bots can fly the same
// rules the browser renders.
import { FUEL, SOL, WIN } from './config.js';
import { collectCache } from './discoveries.js';
import { stepHazards } from './hazards.js';
import { isStranded } from './route.js';
import { beginScan, stepScan } from './scan.js';
import { arrivedAt, stepShip } from './ship.js';
import { dist } from './world.js';

/**
 * Advance the run. input: flight input plus {scan:boolean}.
 * Returns events: {warning, card, cache, assist, outcome}.
 */
export function stepGame(state, input, dt) {
  const events = { warning: null, card: null, cache: null, assist: false, outcome: null };
  if (state.outcome) return events;
  state.time += dt;
  state.sol = state.time / SOL.secondsPerSol;

  const shipEvents = stepShip(state, input, dt);
  if (shipEvents.includes('assist')) events.assist = true;
  events.warning = stepHazards(state, dt);

  if (input.scan) {
    const started = beginScan(state);
    if (started === 'started' || started === 'empty') events.scanStarted = started;
  }
  const card = stepScan(state, dt);
  if (card) {
    events.card = card;
    state.card = card;
  }

  const cache = collectCache(state);
  if (cache) events.cache = cache;

  // Verdicts.
  const homeD = dist(state.ship.x, state.ship.y, state.world.home.x, state.world.home.y);
  if (state.charted >= WIN.chartedNeeded && homeD < 70 && Math.hypot(state.ship.vx, state.ship.vy) < 200) {
    state.outcome = 'win';
  } else if (state.ship.hull <= 0) {
    state.outcome = 'hull';
  } else if (state.sol >= SOL.limit) {
    state.outcome = 'sol';
  } else if (isStranded(state)) {
    state.strandedFor += dt;
    if (state.strandedFor > 2.5) state.outcome = 'stranded';
    else events.warning = 'NO FUEL — DRIFTING';
  } else {
    state.strandedFor = 0;
  }
  if (state.ship.fuel <= FUEL.lowAt && state.ship.fuel > 0 && !events.warning) {
    events.warning = 'LOW FUEL — PLAN THE WAY HOME';
  }
  events.outcome = state.outcome;
  return events;
}

/** Dock check helper for prompts: home in reach with a full enough chart. */
export function canDock(state) {
  return state.charted >= WIN.chartedNeeded
    && arrivedAt(state, state.world.home.x, state.world.home.y, 90);
}
