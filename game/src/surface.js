// Surface play: descend to a charted system and drive the rover across its
// seeded terrain. Salvage nodes pay cargo, data spires pay cores, far-ring
// vaults hold relics, and hazard vents tax the hull while you gather.
import { SURFACE } from './config.js';
import { addSalvage, ringMult } from './economy.js';
import { createRandom } from './random.js';
import { dist } from './world.js';

const WIDTH = 2400;

/** Seeded surface for one system: terrain, zones, nodes, spires, vault, vents. */
export function createSurface(system) {
  const rng = createRandom(1000 + system.id * 7919 + Math.floor(system.seedPhase * 1000));
  const heights = [];
  let h = 0;
  for (let i = 0; i <= 60; i += 1) {
    h += rng.range(-26, 26);
    h = Math.max(-70, Math.min(70, h));
    heights.push(h);
  }
  const groundY = (x) => {
    const t = Math.max(0, Math.min(60, (x / WIDTH) * 60));
    const i = Math.floor(t);
    const f = t - i;
    const a = heights[i];
    const b = heights[Math.min(60, i + 1)];
    return 330 + a + (b - a) * f;
  };
  const zones = [
    { x: 420, name: 'LZ-1', yield: 'FAIR', hazard: 'CLEAR' },
    { x: 1200, name: 'LZ-2', yield: system.ring >= 2 ? 'RICH' : 'FAIR', hazard: 'VENTS' },
    { x: 1980, name: 'LZ-3', yield: 'RICH', hazard: system.ring >= 3 ? 'VENTS' : 'CLEAR' },
  ];
  const nodes = [];
  const nodeCount = 3 + system.ring;
  for (let i = 0; i < nodeCount; i += 1) {
    nodes.push({ x: 260 + i * ((WIDTH - 520) / Math.max(1, nodeCount - 1)) + rng.range(-60, 60), amount: 4 + Math.floor(rng.range(0, 4)), taken: false });
  }
  const spires = [{ x: 760 + rng.range(-80, 80), taken: false }, { x: 1660 + rng.range(-80, 80), taken: false }];
  const vents = zones.filter((z) => z.hazard === 'VENTS').map((z) => ({ x: z.x + rng.range(-120, 120), r: 70 }));
  return {
    systemId: system.id,
    heights,
    groundY,
    zones,
    nodes,
    spires,
    vents,
    vault: system.ring >= 3 ? { x: 2050, taken: false } : null,
    rover: { x: 420, vx: 0 },
    gather: null,
    message: '',
  };
}

/** Descend from flight to the surface of a charted system in reach. */
export function descend(state) {
  if (state.mode !== 'flight') return false;
  let best = null;
  let bestD = Infinity;
  for (const s of state.world.systems) {
    if (!s.charted) continue;
    const d = dist(state.ship.x, state.ship.y, s.x, s.y);
    if (d < 200 + s.planetR && d < bestD) { bestD = d; best = s; }
  }
  if (!best || state.ship.fuel < SURFACE.descendFuel) return false;
  state.ship.fuel -= SURFACE.descendFuel;
  state.mode = 'surface';
  state.surface = createSurface(best);
  state.surfaceSystem = best;
  state.log.push({ sol: Math.floor(state.sol), title: 'Touchdown', text: `Rover down at ${best.name}. Gather, then ascend.` });
  if (state.log.length > 12) state.log.shift();
  return true;
}

/** Ascend back to flight above the surface system. */
export function ascend(state) {
  if (state.mode !== 'surface') return false;
  if (state.ship.fuel < SURFACE.ascendFuel) { state.surface.message = 'NOT ENOUGH FUEL TO ASCEND'; return false; }
  state.ship.fuel -= SURFACE.ascendFuel;
  const s = state.surfaceSystem;
  state.ship.x = s.x + s.planetR + 70;
  state.ship.y = s.y;
  state.ship.vx = 40;
  state.ship.vy = 0;
  state.mode = 'flight';
  state.surface = null;
  state.surfaceSystem = null;
  return true;
}

/**
 * One surface step. input: {left, right, gather}. Returns events
 * {gathered, relic, spire, warning}.
 */
export function stepSurface(state, input, dt) {
  const events = { gathered: 0, relic: false, spire: false, warning: null };
  const surf = state.surface;
  const system = state.surfaceSystem;
  const rover = surf.rover;
  const accel = 260;
  if (input.left) rover.vx -= accel * dt;
  if (input.right) rover.vx += accel * dt;
  rover.vx -= rover.vx * 2.2 * dt;
  rover.vx = Math.max(-190, Math.min(190, rover.vx));
  rover.x = Math.max(60, Math.min(WIDTH - 60, rover.x + rover.vx * dt));

  // Hazard vents tax hull while the rover sits in the plume.
  for (const v of surf.vents) {
    if (Math.abs(rover.x - v.x) < v.r) {
      const shield = state.upgrades.shield ? 0.45 : 1;
      state.ship.hull = Math.max(0, state.ship.hull - SURFACE.ventPerSec * shield * dt);
      events.warning = 'HAZARD VENT — HULL ERODING';
    }
  }

  // Gather channel: hold gather near a node, spire or vault for 1.2s.
  const nearNode = surf.nodes.find((n) => !n.taken && Math.abs(rover.x - n.x) < 46);
  const nearSpire = surf.spires.find((n) => !n.taken && Math.abs(rover.x - n.x) < 46);
  const nearVault = surf.vault && !surf.vault.taken && Math.abs(rover.x - surf.vault.x) < 56 ? surf.vault : null;
  const target = nearNode ? { kind: 'node', ref: nearNode } : nearSpire ? { kind: 'spire', ref: nearSpire } : nearVault ? { kind: 'vault', ref: nearVault } : null;
  if (input.gather && target) {
    if (!surf.gather || surf.gather.ref !== target.ref) surf.gather = { t: 0, kind: target.kind, ref: target.ref };
    surf.gather.t += dt;
    if (surf.gather.t >= SURFACE.gatherSeconds) {
      if (target.kind === 'node') {
        const pay = target.ref.amount * ringMult(system.ring);
        const added = addSalvage(state, pay);
        target.ref.taken = true;
        events.gathered = added;
        if (added > 0) {
          surf.message = `+${added} SALVAGE · cargo ${state.cargo}/30`;
          state.log.push({ sol: Math.floor(state.sol), title: 'Salvage gathered', text: `+${added} salvage at ${system.name} (ring x${ringMult(system.ring)}).` });
        } else {
          surf.message = 'CARGO FULL — sell at a dock';
          state.log.push({ sol: Math.floor(state.sol), title: 'Cargo full', text: `Salvage left at ${system.name}; hold is full.` });
        }
      } else if (target.kind === 'spire') {
        target.ref.taken = true;
        state.dataCores += 1;
        state.discoveries += 1;
        events.spire = true;
        surf.message = '+1 DATA CORE';
        state.log.push({ sol: Math.floor(state.sol), title: 'Data spire', text: `+1 data core read at ${system.name}.` });
      } else {
        target.ref.taken = true;
        state.relics += 1;
        state.discoveries += 1;
        events.relic = true;
        surf.message = `RELIC RECOVERED ${state.relics}/2`;
        state.banner = { title: 'RELIC RECOVERED', text: `${state.relics} of 2 far-ring relics aboard`, until: state.time + 6 };
        state.log.push({ sol: Math.floor(state.sol), title: 'Relic recovered', text: `Far-ring relic ${state.relics}/2 from ${system.name}.` });
      }
      if (state.log.length > 12) state.log.shift();
      surf.gather = null;
    }
  } else {
    surf.gather = null;
  }
  events.gatherTarget = target ? target.kind : null;
  events.gatherFrac = surf.gather ? surf.gather.t / SURFACE.gatherSeconds : 0;
  return events;
}

export { WIDTH as SURFACE_WIDTH };
