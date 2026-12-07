// Discoveries: what a scan finds, and how each find changes the next call.
// Every chart pays salvage at the ring wage; special finds move the frontier
// (a cache, the Veil lane, a reveal) or pay a haul that funds the refit bay.
import { FUEL, HULL } from './config.js';
import { addSalvage, ringMult, scanYield } from './economy.js';

/** Banner copy: the mechanical consequence, in the judge's face. */
function bannerFor(effect, system, yieldText) {
  switch (effect) {
    case 'cache': return { title: 'FUEL CACHE CHARTED', text: `+${FUEL.cacheLarge} FUEL waiting at ${system.name}` };
    case 'shortcut': return { title: 'VEIL LANE OPEN', text: 'JUMP FUEL -20% on legs touching the Veil' };
    case 'reveal': return { title: 'RING 2 REVEALED', text: 'Every ring-2 beacon is on the chart' };
    case 'salvage': return { title: 'SALVAGE HAUL', text: `${yieldText} — sell at a dock, buy refits` };
    case 'repair': return { title: 'HULL PATCHED', text: '+30 HULL from nanogel ore' };
    default: return { title: `${system.site.toUpperCase()} CHARTED`, text: yieldText };
  }
}

/** Card copy per effect: title, what was found, and what it changes. */
const CARDS = {
  data: (s, y) => ({
    title: `${s.site} charted`,
    found: `${s.data} data core${s.data > 1 ? 's' : ''} sealed from ${s.name}. ${y}.`,
    change: 'The chart grows. The far rings pay x3 per find.',
  }),
  cache: (s, y) => ({
    title: `${s.site} charted`,
    found: `A survey fuel cache drifts at ${s.name}: +${FUEL.cacheLarge} fuel on approach. ${y}.`,
    change: 'The safe frontier just moved east. Push deeper, or bank the return.',
  }),
  repair: (s, y) => ({
    title: `${s.site} charted`,
    found: `Nanogel ore at ${s.name} patches the hull: +30 hull. ${y}.`,
    change: 'Asteroid fields are survivable again.',
  }),
  reveal: (s, y) => ({
    title: `${s.site} charted`,
    found: `The listening post at ${s.name} hears every ring-2 beacon. ${y}.`,
    change: 'All ring-2 systems are revealed on the chart.',
  }),
  salvage: (s, y) => ({
    title: `${s.site} charted`,
    found: `A rich haul at ${s.name}: ${y}.`,
    change: 'Sell at Home Beacon or Stasiun Senyap. Refits open the far ring.',
  }),
  shortcut: (s, y) => ({
    title: `${s.site} charted`,
    found: `The Veil Beacon at ${s.name} still answers. ${y}.`,
    change: 'Legs touching the Veil cost 20% less fuel. The far ring opens.',
  }),
};

/** Apply a discovery to the run and return its card. */
export function applyDiscovery(state, system) {
  system.charted = true;
  state.charted += 1;
  state.dataCores += system.data;
  state.discoveries += 1;
  const paid = addSalvage(state, scanYield(system));
  const yieldText = `+${paid} SALVAGE · cargo ${state.cargo}/30 · RING ${['', 'I', 'II', 'III'][system.ring]} x${ringMult(system.ring)}`;
  const card = CARDS[system.effect](system, yieldText);
  if (system.effect === 'cache') {
    state.caches.push({ x: system.x + 90, y: system.y + 40, amount: FUEL.cacheLarge, used: false, name: `${system.name} cache` });
  }
  if (system.effect === 'repair') state.ship.hull = Math.min(HULL.max, state.ship.hull + 30);
  if (system.effect === 'reveal') for (const s of state.world.systems) if (s.ring === 2) s.revealed = true;
  if (system.effect === 'salvage' && system.kind === 'crystal') for (const s of state.world.systems) s.revealed = true;
  if (system.effect === 'shortcut') state.upgrades.shortcut = true;
  const banner = bannerFor(system.effect, system, yieldText);
  state.banner = { ...banner, until: state.time + 6 };
  state.log.push({ sol: Math.floor(state.sol), title: card.title, text: `${yieldText}. ${card.change}` });
  if (state.log.length > 12) state.log.shift();
  return { ...card, systemName: system.name, site: system.site, data: system.data, yieldText };
}

/** Pick up a fuel cache the ship has drifted onto. Returns the cache or null. */
export function collectCache(state) {
  const ship = state.ship;
  for (const c of state.caches) {
    if (c.used) continue;
    if (Math.hypot(ship.x - c.x, ship.y - c.y) < 46) {
      c.used = true;
      ship.fuel = Math.min(state.ship.fuelMax, ship.fuel + c.amount);
      state.log.push({ sol: Math.floor(state.sol), title: 'Fuel cache', text: `+${c.amount} fuel from ${c.name}.` });
      return c;
    }
  }
  return null;
}

/** One-line refit summary for the HUD. */
export function upgradeSummary(state) {
  const parts = [];
  if (state.upgrades.scanner) parts.push('SCANNER');
  if (state.upgrades.thruster) parts.push('DRIVE');
  if (state.upgrades.shield) parts.push('AEGIS');
  if (state.upgrades.tank) parts.push('LONG TANK');
  if (state.upgrades.shortcut) parts.push('VEIL LANE');
  return parts.length ? parts.join(' · ') : 'standard fit';
}
