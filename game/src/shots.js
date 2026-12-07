// Screenshot staging behind ?shot=cover|surface|shop|complete. Each scene
// plays the real rules forward with a scripted pilot, so every frame is a
// true render of the game mid-run, identical for the same seed. The same
// expedition bot drives the Node tests.
import { STEP } from './config.js';
import { buyItem, sellCargo } from './economy.js';
import { hazardAt } from './hazards.js';
import { stepGame } from './sim.js';
import { dist } from './world.js';

const IDLE = { turn: 0, thrust: false, boost: false, brake: false, aiming: false, scan: false, descend: false, ascend: false, surface: { left: false, right: false, gather: false } };

/** Scripted pilot: PD steering toward a point, braking on approach. */
export function pilotInput(state, tx, ty, arriveSpeed = 60) {
  const ship = state.ship;
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  let desiredSpeed = Math.min(215, Math.max(arriveSpeed, d * 0.55));
  // A prudent pilot drifts slow through asteroid fields, as the HUD warns.
  const hazard = hazardAt(state, ship.x, ship.y);
  if (hazard && hazard.kind === 'asteroid') desiredSpeed = Math.min(desiredSpeed, 50);
  const dvx = (dx / (d || 1)) * desiredSpeed - ship.vx;
  const dvy = (dy / (d || 1)) * desiredSpeed - ship.vy;
  const dv = Math.hypot(dvx, dvy);
  if (dv < 14) return { ...IDLE };
  return {
    ...IDLE,
    thrust: true,
    boost: dv > 150,
    aiming: true,
    aimX: ship.x + dvx,
    aimY: ship.y + dvy,
  };
}

/** Fly the scripted pilot to a system and scan it (cone aimed by the pilot). */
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

/** Fly home (or to the station), sell cargo, buy the named refits. */
export function sellAndBuy(state, itemIds = []) {
  const home = state.world.home;
  for (let i = 0; i < 120 / STEP && !state.outcome; i += 1) {
    stepGame(state, pilotInput(state, home.x, home.y, 25), STEP);
    if (dist(state.ship.x, state.ship.y, home.x, home.y) < 120) break;
  }
  sellCargo(state);
  for (const id of itemIds) buyItem(state, id);
}

/** Descend at a charted system, gather nodes/spires/vault, ascend. */
export function descendAndGather(state, systemId, { relic = false } = {}) {
  const target = state.world.systems[systemId];
  for (let i = 0; i < 90 / STEP && !state.outcome && state.mode !== 'surface'; i += 1) {
    const input = pilotInput(state, target.x, target.y, 30);
    if (dist(state.ship.x, state.ship.y, target.x, target.y) < 180 + target.planetR) input.descend = true;
    stepGame(state, input, STEP);
  }
  if (state.mode !== 'surface') return false;
  const surf = state.surface;
  const stops = [
    ...surf.nodes.map((n) => n.x),
    ...surf.spires.map((n) => n.x),
    ...(relic && surf.vault ? [surf.vault.x] : []),
  ].sort((a, b) => a - b);
  for (const stopX of stops) {
    for (let i = 0; i < 30 / STEP && !state.outcome; i += 1) {
      const dx = stopX - surf.rover.x;
      const input = { ...IDLE, surface: { left: dx < -8, right: dx > 8, gather: Math.abs(dx) <= 8 } };
      const before = state.cargo + state.dataCores + state.relics;
      stepGame(state, input, STEP);
      if (Math.abs(dx) <= 8 && state.cargo + state.dataCores + state.relics > before) break;
      if (Math.abs(dx) <= 8 && !surf.gather && i > 90) break;
    }
  }
  for (let i = 0; i < 5 / STEP && state.mode === 'surface'; i += 1) {
    stepGame(state, { ...IDLE, ascend: true }, STEP);
  }
  return state.mode === 'flight';
}

/** The full expedition: chart, gather, sell, refit, relics, dock home. */
export function runExpedition(state) {
  flyAndScan(state, 1, 60);
  flyAndScan(state, 0, 60);
  flyAndScan(state, 3, 60);
  sellAndBuy(state, []);
  flyAndScan(state, 4, 90);
  descendAndGather(state, 4);
  sellAndBuy(state, ['tank', 'shield', 'scanner']);
  flyAndScan(state, 7, 90);
  flyAndScan(state, 8, 110);
  descendAndGather(state, 8, { relic: true });
  flyAndScan(state, 9, 110);
  descendAndGather(state, 9, { relic: true });
  const home = state.world.home;
  for (let i = 0; i < 150 / STEP && !state.outcome; i += 1) {
    stepGame(state, pilotInput(state, home.x, home.y, 20), STEP);
  }
  return state;
}

/**
 * Stage one screenshot scene on a fresh state. cover: scan cone answering
 * at the storm heart with the Veil banner up; surface: rover mid-gather;
 * shop: refit bay + route card at home; complete: the graded win.
 */
export function stageShot(name, state) {
  const sys = state.world.systems;
  if (name === 'surface') {
    flyAndScan(state, 1, 60);
    flyAndScan(state, 4, 90);
    const target = sys[4];
    for (let i = 0; i < 90 / STEP && state.mode !== 'surface'; i += 1) {
      const input = pilotInput(state, target.x, target.y, 30);
      if (dist(state.ship.x, state.ship.y, target.x, target.y) < 180 + target.planetR) input.descend = true;
      stepGame(state, input, STEP);
    }
    const surf = state.surface;
    // Gather the first node fully so the yield message is on screen.
    const first = surf.nodes[0];
    for (let i = 0; i < 30 / STEP; i += 1) {
      const dx = first.x - surf.rover.x;
      const before = state.cargo;
      stepGame(state, { ...IDLE, surface: { left: dx < -8, right: dx > 8, gather: Math.abs(dx) <= 8 } }, STEP);
      if (state.cargo > before) break;
    }
    // Drive to the node nearest a vent and catch the gather mid-channel.
    const ventNode = surf.nodes.filter((n) => !n.taken).sort((a, b) => {
      const dv = (n) => Math.min(...surf.vents.map((v) => Math.abs(v.x - n.x)), 9999);
      return dv(a) - dv(b);
    })[0] ?? surf.nodes[1];
    for (let i = 0; i < 30 / STEP; i += 1) {
      const dx = ventNode.x - surf.rover.x;
      stepGame(state, { ...IDLE, surface: { left: dx < -8, right: dx > 8, gather: Math.abs(dx) <= 8 } }, STEP);
      if (surf.gather && surf.gather.t > 0.65) break;
    }
    state.targetId = 4;
    return state;
  }
  if (name === 'shop') {
    flyAndScan(state, 1, 60);
    flyAndScan(state, 0, 60);
    flyAndScan(state, 3, 60);
    sellAndBuy(state, []);
    flyAndScan(state, 4, 90);
    descendAndGather(state, 4);
    sellAndBuy(state, ['scanner', 'thruster', 'fuel', 'fuel']);
    state.shopOpen = true;
    state.targetId = 8;
    state.card = null;
    return state;
  }
  if (name === 'complete') {
    runExpedition(state);
    state.targetId = 11;
    state.card = null;
    return state;
  }
  // cover: ring-1 finds + a surface gather sold for the Long Tank, cache
  // and Veil charted, cone answering at the storm heart, planet cropped.
  flyAndScan(state, 1, 60);
  flyAndScan(state, 0, 60);
  flyAndScan(state, 2, 60);
  descendAndGather(state, 1);
  sellAndBuy(state, ['tank']);
  flyAndScan(state, 4, 90);
  flyAndScan(state, 7, 90);
  const target = sys[8];
  flyTo(state, target.x - 175, target.y + 64, 22);
  state.ship.angle = Math.atan2(target.y - state.ship.y, target.x - state.ship.x);
  state.ship.vx = Math.cos(state.ship.angle) * 55;
  state.ship.vy = Math.sin(state.ship.angle) * 55;
  stepGame(state, { ...IDLE, scan: true, aiming: true, aimX: target.x, aimY: target.y, thrust: true }, STEP);
  for (let i = 0; i < 0.72 / STEP; i += 1) {
    stepGame(state, { ...IDLE, aiming: true, aimX: target.x, aimY: target.y, thrust: true }, STEP);
  }
  if (state.banner) state.banner.until = state.time + 6;
  state.targetId = 8;
  state.card = null;
  return state;
}
