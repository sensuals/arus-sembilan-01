// Screenshot staging behind ?shot=cover|scan|far|complete. Each scene plays
// the real rules forward with a scripted pilot, so every frame is a true
// render of the game mid-run, identical for the same seed.
import { STEP } from './config.js';
import { stepGame } from './sim.js';
import { dist } from './world.js';

/** Scripted pilot: PD steering toward a point, braking on approach. */
export function pilotInput(state, tx, ty, arriveSpeed = 60) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  const desiredSpeed = Math.min(215, Math.max(arriveSpeed, d * 0.55));
  const dvx = (dx / (d || 1)) * desiredSpeed - ship.vx;
  const dvy = (dy / (d || 1)) * desiredSpeed - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv < 14) return { turn: 0, thrust: false, boost: false, brake: false, aiming: false, scan: false };
  return {
    turn: 0,
    thrust: true,
    boost: dv > 150,
    brake: false,
    aiming: true,
    aimX: ship.x + dvx,
    aimY: ship.y + dvy,
    scan: false,
  };
}

/** Fly the scripted pilot to a system and scan it. Returns steps flown. */
export function flyAndScan(state, systemId, maxSeconds = 90) {
  const target = state.world.systems[systemId];
  let steps = 0;
  const limit = Math.floor(maxSeconds / STEP);
  while (steps < limit && !state.outcome) {
    const d = dist(state.ship.x, state.ship.y, target.x, target.y);
    const input = pilotInput(state, target.x, target.y, 40);
    if (d < 150 + target.planetR && Math.hypot(state.ship.vx, state.ship.vy) < 150) input.scan = true;
    stepGame(state, input, STEP);
    steps += 1;
    if (target.charted && !state.scan) break;
  }
  state.card = null;
  // A prudent pilot tops up at a fresh cache before pushing on.
  for (const c of state.caches) {
    if (!c.used && dist(state.ship.x, state.ship.y, c.x, c.y) < 800) {
      for (let i = 0; i < 40 / STEP && !c.used && !state.outcome; i += 1) {
        stepGame(state, pilotInput(state, c.x, c.y, 30), STEP);
      }
    }
  }
  return steps;
}

/** Fly to a point without scanning (for staging mid-flight frames). */
export function flyTo(state, tx, ty, seconds) {
  const limit = Math.floor(seconds / STEP);
  for (let i = 0; i < limit && !state.outcome; i += 1) {
    stepGame(state, pilotInput(state, tx, ty, 120), STEP);
  }
}

/**
 * Stage one screenshot scene on a fresh state. cover: mid-flight with a log;
 * scan: the pulse answering at the ice crater; far: low fuel at ring 3;
 * complete: the winning dock.
 */
export function stageShot(name, state) {
  const sys = state.world.systems;
  if (name === 'scan') {
    flyAndScan(state, 1, 60);
    flyAndScan(state, 2, 60);
    // Scan Nusa Metana to completion: the frame catches the discovery card
    // open, the cache revealed, and the route east redrawn.
    const target = sys[4];
    const ax = target.x - target.planetR - 105;
    const ay = target.y + 30;
    for (let i = 0; i < 90 / STEP; i += 1) {
      const d = dist(state.ship.x, state.ship.y, ax, ay);
      const input = pilotInput(state, ax, ay, 24);
      if (d < 46 && Math.hypot(state.ship.vx, state.ship.vy) < 120) { input.scan = true; stepGame(state, input, STEP); break; }
      stepGame(state, input, STEP);
    }
    for (let i = 0; i < 2.2 / STEP && !target.charted; i += 1) {
      stepGame(state, pilotInput(state, ax, ay, 18), STEP);
    }
    // A few drifting steps with the card open, burn toward the new frontier.
    const next = sys[8];
    for (let i = 0; i < 0.7 / STEP; i += 1) {
      stepGame(state, { turn: 0, thrust: true, boost: false, brake: false, aiming: true, aimX: next.x, aimY: next.y, scan: false }, STEP);
    }
    state.targetId = 8;
    return state;
  }
  if (name === 'far') {
    flyAndScan(state, 1, 60);
    flyAndScan(state, 4, 90);
    flyAndScan(state, 7, 90);
    flyAndScan(state, 5, 90);
    // Burn east toward the storm heart, stop mid-flight with the tank low.
    const target = sys[8];
    flyTo(state, target.x - 260, target.y + 60, 16);
    state.ship.fuel = Math.min(state.ship.fuel, 21);
    state.targetId = 8;
    state.card = null;
    return state;
  }
  if (name === 'complete') {
    for (const id of [1, 0, 3, 4, 5, 7, 8]) flyAndScan(state, id, 110);
    const home = state.world.home;
    for (let i = 0; i < 120 / STEP && !state.outcome; i += 1) {
      stepGame(state, pilotInput(state, home.x, home.y, 20), STEP);
    }
    state.targetId = 11;
    return state;
  }
  // cover: three finds logged, burning toward the methane sea.
  flyAndScan(state, 1, 60);
  flyAndScan(state, 0, 60);
  flyAndScan(state, 2, 60);
  const target = sys[4];
  flyTo(state, target.x - 320, target.y - 40, 9);
  state.targetId = 4;
  state.card = null;
  return state;
}
