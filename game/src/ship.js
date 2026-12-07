// Arus-9 flight: Newtonian drift with a readable thrust feel. Burns cost fuel,
// coasting is free, and big planets bend the path enough to reward a slingshot.
import { FUEL, GRAVITY, SHIP, WORLD } from './config.js';
import { dist } from './world.js';

/** Gravity pull from every sizeable planet, strongest inside GRAVITY.range. */
export function gravityAt(state, x, y) {
  let ax = 0;
  let ay = 0;
  let nearest = null;
  let nearestD = Infinity;
  for (const s of state.world.systems) {
    if (s.planetR < 44) continue;
    const d = dist(x, y, s.x, s.y);
    if (d < nearestD) { nearestD = d; nearest = s; }
    if (d > s.planetR + GRAVITY.range || d < 1) continue;
    const pull = GRAVITY.strength / Math.max(d * d, 900);
    ax += ((s.x - x) / d) * pull;
    ay += ((s.y - y) / d) * pull;
  }
  return { ax, ay, nearest, nearestD };
}

/**
 * Advance the ship one step. input: {turn, thrust, boost, brake, aimX, aimY, aiming}
 * Returns event flags: 'assist' when a slingshot clearly gained speed.
 * BURN route mode flies every thrust at boost profile, as the card priced.
 */
export function stepShip(state, input, dt) {
  const ship = state.ship;
  const events = [];
  if (input.aiming) {
    const wanted = Math.atan2(input.aimY - ship.y, input.aimX - ship.x);
    let diff = wanted - ship.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    ship.angle += Math.max(-SHIP.turnRate * dt, Math.min(SHIP.turnRate * dt, diff));
  } else if (input.turn !== 0) {
    ship.angle += input.turn * SHIP.turnRate * dt;
  }

  const thrustMul = state.upgrades.thruster ? 1.35 : 1;
  const burnMul = state.upgrades.thruster ? 0.8 : 1;
  const boost = !!input.boost || state.routeMode === 'burn';
  ship.thrusting = false;
  ship.boosting = false;
  if (input.thrust && ship.fuel > 0) {
    const accel = (boost ? SHIP.boostAccel : SHIP.thrustAccel) * thrustMul;
    ship.vx += Math.cos(ship.angle) * accel * dt;
    ship.vy += Math.sin(ship.angle) * accel * dt;
    ship.fuel = Math.max(0, ship.fuel - (boost ? FUEL.boostBurnPerSec : FUEL.burnPerSec) * burnMul * dt);
    ship.thrusting = true;
    ship.boosting = boost;
  }
  if (input.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 1) {
      const cut = Math.min(speed, SHIP.brakeAccel * dt);
      ship.vx -= (ship.vx / speed) * cut;
      ship.vy -= (ship.vy / speed) * cut;
      ship.fuel = Math.max(0, ship.fuel - FUEL.burnPerSec * 0.55 * burnMul * dt);
      ship.thrusting = true;
    }
  }

  const speedBefore = Math.hypot(ship.vx, ship.vy);
  const g = gravityAt(state, ship.x, ship.y);
  ship.vx += g.ax * dt;
  ship.vy += g.ay * dt;

  const speed = Math.hypot(ship.vx, ship.vy);
  const dragK = SHIP.drag + Math.max(0, speed - SHIP.cruiseSpeed) * 0.0016;
  ship.vx -= ship.vx * dragK * dt;
  ship.vy -= ship.vy * dragK * dt;

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(30, Math.min(WORLD.width - 30, ship.x));
  ship.y = Math.max(30, Math.min(WORLD.height - 30, ship.y));

  // A slingshot: gravity clearly added speed near a planet, once per pass.
  if (g.nearest && g.nearestD < g.nearest.planetR + 130 && speedBefore > 60
      && Math.hypot(ship.vx, ship.vy) > speedBefore + 6 && state.time - state.lastAssistAt > 6) {
    state.lastAssistAt = state.time;
    state.assists += 1;
    events.push('assist');
  }

  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 90) ship.trail.shift();
  return events;
}

/**
 * Where the drift goes if the burn stops now: a dotted prediction whose colour
 * is the risk. Cyan is open space, amber bends near a planet, red hits one.
 */
export function predictDrift(state, seconds = 3.2) {
  const ship = state.ship;
  const points = [];
  let x = ship.x;
  let y = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  let risk = 'safe';
  const dt = 1 / 30;
  const steps = Math.floor(seconds / dt);
  for (let i = 0; i < steps; i += 1) {
    const g = gravityAt(state, x, y);
    vx += g.ax * dt;
    vy += g.ay * dt;
    x += vx * dt;
    y += vy * dt;
    if (i % 3 === 0) points.push({ x, y });
    if (g.nearest) {
      if (g.nearestD < g.nearest.planetR + 14) { risk = 'hit'; break; }
      if (g.nearestD < g.nearest.planetR + 120) risk = 'bend';
    }
  }
  return { points, risk };
}

/** True when the ship is slow enough near a point to scan or dock. */
export function arrivedAt(state, x, y, radius) {
  const ship = state.ship;
  return dist(ship.x, ship.y, x, y) < radius && Math.hypot(ship.vx, ship.vy) < 190;
}
