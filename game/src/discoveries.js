// Discoveries: what a scan finds, and how each find changes the next decision.
// A cache moves the safe frontier, an upgrade rewrites the route maths, and
// the log keeps the story where the pilot can read it.
import { FUEL, HULL } from './config.js';

/** Card copy per effect: title, what was found, and what it changes. */
const CARDS = {
  data: (s) => ({
    title: `${s.site} charted`,
    found: `${s.data} data core${s.data > 1 ? 's' : ''} sealed from ${s.name}.`,
    change: 'The chart grows. The far rings pay more per sol.',
  }),
  cache: (s) => ({
    title: `${s.site} charted`,
    found: `A survey fuel cache drifts at ${s.name}: +${FUEL.cacheLarge} fuel on approach.`,
    change: 'The safe frontier just moved east. Push deeper, or bank the return.',
  }),
  repair: (s) => ({
    title: `${s.site} charted`,
    found: `Nanogel ore at ${s.name} patches the hull: +30 hull.`,
    change: 'Asteroid fields are survivable again.',
  }),
  reveal: (s) => ({
    title: `${s.site} charted`,
    found: `The listening post at ${s.name} hears every ring-2 beacon.`,
    change: 'All ring-2 systems are revealed on the chart.',
  }),
  scanner: (s) => ({
    title: `${s.site} charted`,
    found: `Crystal lenses at ${s.name} rebuild the scanner.`,
    change: 'Scan range nearly doubles. Every system is revealed.',
  }),
  thruster: (s) => ({
    title: `${s.site} charted`,
    found: `A working drive block on the derelict at ${s.name}.`,
    change: 'Thrust +35%, fuel burn -20%. Every leg got cheaper.',
  }),
  shortcut: (s) => ({
    title: `${s.site} charted`,
    found: `The Veil Beacon at ${s.name} still answers.`,
    change: 'Legs touching the Veil cost about half. The far ring opens.',
  }),
  shield: (s) => ({
    title: `${s.site} charted`,
    found: `Aegis plating salvaged at ${s.name}.`,
    change: 'Nebula and asteroid damage halved.',
  }),
};

/** Apply a discovery to the run and return its card. */
export function applyDiscovery(state, system) {
  system.charted = true;
  state.charted += 1;
  state.dataCores += system.data;
  const card = CARDS[system.effect](system);
  if (system.effect === 'cache') {
    state.caches.push({ x: system.x + 90, y: system.y + 40, amount: FUEL.cacheLarge, used: false, name: `${system.name} cache` });
  }
  if (system.effect === 'repair') state.ship.hull = Math.min(HULL.max, state.ship.hull + 30);
  if (system.effect === 'reveal') for (const s of state.world.systems) if (s.ring === 2) s.revealed = true;
  if (system.effect === 'scanner') {
    state.upgrades.scanner = true;
    for (const s of state.world.systems) s.revealed = true;
  }
  if (system.effect === 'thruster') state.upgrades.thruster = true;
  if (system.effect === 'shortcut') state.upgrades.shortcut = true;
  if (system.effect === 'shield') state.upgrades.shield = true;
  state.log.push({ sol: Math.floor(state.sol), title: card.title, text: card.change });
  if (state.log.length > 12) state.log.shift();
  return { ...card, systemName: system.name, site: system.site, data: system.data };
}

/** Pick up a fuel cache the ship has drifted onto. Returns the cache or null. */
export function collectCache(state) {
  const ship = state.ship;
  for (const c of state.caches) {
    if (c.used) continue;
    if (Math.hypot(ship.x - c.x, ship.y - c.y) < 46) {
      c.used = true;
      ship.fuel = Math.min(FUEL.max, ship.fuel + c.amount);
      state.log.push({ sol: Math.floor(state.sol), title: 'Fuel cache', text: `+${c.amount} fuel from ${c.name}.` });
      return c;
    }
  }
  return null;
}

/** One-line upgrade summary for the HUD. */
export function upgradeSummary(state) {
  const parts = [];
  if (state.upgrades.scanner) parts.push('SCANNER');
  if (state.upgrades.thruster) parts.push('DRIVE');
  if (state.upgrades.shield) parts.push('AEGIS');
  if (state.upgrades.shortcut) parts.push('VEIL LANE');
  return parts.length ? parts.join(' · ') : 'standard fit';
}
