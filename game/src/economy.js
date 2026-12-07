// Economy: salvage is the reason to go further. Scans and surface gathers
// fill the cargo hold (unbanked, lost if stranded); selling at a dock turns
// it into credits (banked forever), and credits buy the refits that open
// the far ring. Ring multipliers pay x1/x2/x3 so distance is a wage.
import { ECON } from './config.js';
import { dist } from './world.js';

/** Ring wage multiplier: ring 1 pays x1, ring 2 x2, ring 3 x3. */
export function ringMult(ring) {
  return ECON.ringMult[ring] ?? 1;
}

/** Salvage a scan of this system pays into cargo. */
export function scanYield(system) {
  return (3 + system.data * 2) * ringMult(system.ring);
}

/** Add salvage to cargo, capped. Returns how much actually fit. */
export function addSalvage(state, amount) {
  const room = ECON.cargoCap - state.cargo;
  const added = Math.max(0, Math.min(amount, room));
  state.cargo += added;
  return added;
}

/** Where cargo can be sold and refits bought: home, or the silent station once charted. */
export function dockNear(state) {
  const homeD = dist(state.ship.x, state.ship.y, state.world.home.x, state.world.home.y);
  if (homeD < 170) return 'Home Beacon';
  const station = state.world.systems.find((s) => s.kind === 'station');
  if (station && station.charted && dist(state.ship.x, state.ship.y, station.x, station.y) < 170) return 'Stasiun Senyap';
  return null;
}

/** Sell the whole cargo hold. Returns credits gained (0 when hold empty). */
export function sellCargo(state) {
  if (state.cargo <= 0) return 0;
  const gained = state.cargo * ECON.sellPrice;
  state.credits += gained;
  state.bankedLifetime += gained;
  const units = state.cargo;
  state.cargo = 0;
  state.log.push({ sol: Math.floor(state.sol), title: 'Cargo sold', text: `${units} salvage banked for ${gained} CR.` });
  if (state.log.length > 12) state.log.shift();
  return gained;
}

/** The refit catalogue: four permanent upgrades plus fuel and repairs. */
export const SHOP_ITEMS = [
  { id: 'scanner', name: 'Crystal Scanner', price: 150, desc: 'Scan radius 330, scan 0.8s' },
  { id: 'thruster', name: 'Drive Block', price: 180, desc: 'Thrust +35%, burn -20%' },
  { id: 'shield', name: 'Aegis Plating', price: 160, desc: 'Hazard damage x0.45' },
  { id: 'tank', name: 'Long Tank', price: 200, desc: 'Fuel max 150, fitted full' },
  { id: 'fuel', name: 'Fuel +25', price: 50, desc: 'Top up the tanks' },
  { id: 'repair', name: 'Hull +25', price: 25, desc: 'Patch the plating' },
];

/** Buy one refit. Returns {ok, reason}; never spends on a refusal. */
export function buyItem(state, id) {
  const item = SHOP_ITEMS.find((i) => i.id === id);
  if (!item) return { ok: false, reason: 'unknown item' };
  if (id !== 'fuel' && id !== 'repair' && state.upgrades[id]) return { ok: false, reason: 'already fitted' };
  if (state.credits < item.price) return { ok: false, reason: `need ${item.price} CR` };
  state.credits -= item.price;
  if (id === 'fuel') state.ship.fuel = Math.min(state.ship.fuelMax, state.ship.fuel + 25);
  else if (id === 'repair') state.ship.hull = Math.min(100, state.ship.hull + 25);
  else if (id === 'tank') { state.upgrades.tank = true; state.ship.fuelMax = 150; state.ship.fuel = 150; }
  else state.upgrades[id] = true;
  state.log.push({ sol: Math.floor(state.sol), title: 'Refit', text: `${item.name} fitted for ${item.price} CR.` });
  if (state.log.length > 12) state.log.shift();
  return { ok: true, reason: item.name };
}

/** How many of the four permanent refits are fitted. */
export function upgradeCount(state) {
  return ['scanner', 'thruster', 'shield', 'tank'].filter((k) => state.upgrades[k]).length;
}

/** Contract progress: chart 7, recover 2 relics, bank 400 lifetime credits. */
export function contracts(state) {
  return [
    { label: 'Chart 7 sites + dock home', done: state.charted >= 7, progress: `${Math.min(state.charted, 7)}/7` },
    { label: 'Recover 2 far-ring relics', done: state.relics >= 2, progress: `${Math.min(state.relics, 2)}/2` },
    { label: 'Bank 400 CR lifetime', done: state.bankedLifetime >= 400, progress: `${Math.min(state.bankedLifetime, 400)}/400` },
  ];
}
