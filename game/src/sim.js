// One step of the whole game: flight or surface, hazards, scan, caches,
// the sol clock and the win/lose verdicts. Pure logic with no DOM, so Node
// bots can fly the same rules the browser renders.
import { FUEL, SOL, WIN } from './config.js';
import { collectCache } from './discoveries.js';
import { dockNear } from './economy.js';
import { stepHazards } from './hazards.js';
import { isStranded } from './route.js';
import { beginScan, stepScan } from './scan.js';
import { arrivedAt, stepShip } from './ship.js';
import { ascend, descend, stepSurface } from './surface.js';
import { dist } from './world.js';

/**
 * Advance the run. input: flight input plus {scan, descend, ascend,
 * surface:{left,right,gather}}. Returns events for sound and prompts.
 */
export function stepGame(state, input, dt) {
  const events = { warning: null, card: null, cache: null, assist: false, outcome: null, gathered: 0, relic: false, spire: false, descended: false, ascended: false };
  if (state.outcome) return events;
  state.time += dt;
  state.sol = state.time / SOL.secondsPerSol;

  if (state.mode === 'surface') {
    const se = stepSurface(state, input.surface ?? { left: false, right: false, gather: false }, dt);
    events.gathered = se.gathered;
    events.relic = se.relic;
    events.spire = se.spire;
    events.warning = se.warning;
    events.gatherFrac = se.gatherFrac;
    events.gatherTarget = se.gatherTarget;
    if (input.ascend && ascend(state)) events.ascended = true;
  } else {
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
    if (input.descend && descend(state)) events.descended = true;
  }

  // Verdicts.
  const homeD = dist(state.ship.x, state.ship.y, state.world.home.x, state.world.home.y);
  if (state.mode === 'flight' && state.charted >= WIN.chartedNeeded && homeD < 70 && Math.hypot(state.ship.vx, state.ship.vy) < 200) {
    state.outcome = 'win';
  } else if (state.ship.hull <= 0) {
    state.outcome = 'hull';
  } else if (state.sol >= SOL.limit) {
    state.outcome = 'sol';
  } else if (state.mode === 'flight' && isStranded(state)) {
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
  events.dock = state.mode === 'flight' ? dockNear(state) : null;
  return events;
}

/** Dock check helper for prompts: home in reach with a full enough chart. */
export function canDock(state) {
  return state.charted >= WIN.chartedNeeded
    && arrivedAt(state, state.world.home.x, state.world.home.y, 90);
}
