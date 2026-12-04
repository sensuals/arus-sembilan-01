// Hazards: asteroid fields and nebula veils. They tax hull and speed, so the
// straight line east is a choice with a price, and the Aegis plating matters.
import { HULL } from './config.js';
import { dist } from './world.js';

/** Which hazard field holds a point, or null. */
export function hazardAt(state, x, y) {
  for (const h of state.world.hazards) {
    if (dist(x, y, h.x, h.y) < h.radius) return h;
  }
  return null;
}

/**
 * Apply one step of hazard wear. Returns a warning label for the HUD when the
 * ship is being hurt, else null. Nebula drag slows the ship as well.
 */
export function stepHazards(state, dt) {
  const ship = state.ship;
  const hazard = hazardAt(state, ship.x, ship.y);
  if (!hazard) return null;
  const shield = state.upgrades.shield ? HULL.shieldFactor : 1;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (hazard.kind === 'asteroid') {
    if (speed > 55) {
      ship.hull = Math.max(0, ship.hull - HULL.asteroidPerSec * shield * dt);
      return 'ASTEROID FIELD — HULL TAKING HITS';
    }
    return 'ASTEROID FIELD — DRIFT SLOW';
  }
  ship.hull = Math.max(0, ship.hull - HULL.nebulaPerSec * shield * dt);
  ship.vx -= ship.vx * 0.25 * dt;
  ship.vy -= ship.vy * 0.25 * dt;
  return 'NEBULA VEIL — HULL ERODING';
}

/** Route risk label for a leg: does the straight line cross a hazard? */
export function legRisk(state, fromX, fromY, toX, toY) {
  const steps = 24;
  let worst = 'CLEAR';
  for (let i = 1; i < steps; i += 1) {
    const x = fromX + ((toX - fromX) * i) / steps;
    const y = fromY + ((toY - fromY) * i) / steps;
    const h = hazardAt(state, x, y);
    if (h && h.kind === 'asteroid') return 'ASTEROIDS ON LINE';
    if (h) worst = 'NEBULA ON LINE';
  }
  return worst;
}
