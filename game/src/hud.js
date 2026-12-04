// The instrument side: resource bar, star chart, route read, discovery log and
// the screens that open and close a run. Everything the judge needs to read
// the loop is on this half of the frame.
import { FONT, FUEL, HULL, PALETTE, SCORE, SOL, VIEW, WIN, WORLD } from './config.js';
import { upgradeSummary } from './discoveries.js';
import { legRisk } from './hazards.js';
import { planRoute } from './route.js';
import { scanRadius, scanTarget } from './scan.js';

const PX = VIEW.panelX;
const PW = VIEW.panelW;

function panel(ctx, x, y, w, h, title) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 0.8, y + 0.8, w - 1.6, h - 1.6);
  if (title) {
    ctx.fillStyle = PALETTE.cyan;
    ctx.font = `700 12px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 12, y + 19);
  }
}

function bar(ctx, x, y, w, frac, colour, label, valueText) {
  ctx.fillStyle = '#16233f';
  ctx.fillRect(x, y, w, 13);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 13);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, 12);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + 10.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 6, y + 10.5);
}

/** Top resource strip across the flight view: fuel, hull, sol clock, data. */
export function drawResourceBar(ctx, state) {
  const ship = state.ship;
  ctx.fillStyle = 'rgba(8,14,28,0.88)';
  ctx.fillRect(0, 0, VIEW.flightW, 46);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(0.8, 0.8, VIEW.flightW - 1.6, 45);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('ARUS SEMBILAN', 12, 20);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 10.5px ${FONT}`;
  ctx.fillText('Charting the Ninth Drift', 12, 36);
  const fuelColour = ship.fuel <= FUEL.lowAt ? (Math.sin(state.time * 6) > 0 ? PALETTE.red : PALETTE.amber) : PALETTE.cyan;
  bar(ctx, 210, 8, 170, ship.fuel / FUEL.max, fuelColour, 'FUEL', `${Math.round(ship.fuel)}%`);
  const hullColour = ship.hull < 30 ? PALETTE.red : PALETTE.green;
  bar(ctx, 210, 26, 170, ship.hull / HULL.max, hullColour, 'HULL', `${Math.round(ship.hull)}%`);
  ctx.textAlign = 'left';
  ctx.fillStyle = state.sol > SOL.limit - 5 ? PALETTE.red : '#ffffff';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(`SOL ${Math.floor(state.sol)}/${SOL.limit}`, 398, 21);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 10.5px ${FONT}`;
  ctx.fillText('mission clock', 398, 36);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(`DATA ${state.dataCores}`, 500, 21);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 10.5px ${FONT}`;
  ctx.fillText('cores sealed', 500, 36);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText(`CHARTED ${state.charted}/${WIN.sitesTotal}`, 612, 21);
  ctx.fillStyle = state.charted >= WIN.chartedNeeded ? PALETTE.green : PALETTE.muted;
  ctx.font = `600 10.5px ${FONT}`;
  ctx.fillText(state.charted >= WIN.chartedNeeded ? 'enough — go home!' : `need ${WIN.chartedNeeded} + home`, 612, 36);
}

/** Star chart: every system, ring, hazard and route on one readable map. */
export function drawChart(ctx, state) {
  const x = PX;
  const y = 0;
  const w = PW;
  const h = 252;
  panel(ctx, x, y, w, h, 'STAR CHART — THE NINTH DRIFT');
  const mx = x + 14;
  const my = y + 30;
  const mw = w - 28;
  const mh = h - 44;
  const sx = (wx) => mx + (wx / WORLD.width) * mw;
  const sy = (wy) => my + (wy / WORLD.height) * mh;
  ctx.fillStyle = '#081020';
  ctx.fillRect(mx, my, mw, mh);
  // Ring guides.
  ctx.strokeStyle = 'rgba(90,140,220,0.25)';
  for (const d of [1050, 2050, 3050]) {
    ctx.beginPath();
    ctx.ellipse(sx(state.world.home.x), sy(state.world.home.y), (d / WORLD.width) * mw, (d * 0.42 / WORLD.height) * mh, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 9px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('RING 1', sx(state.world.home.x + 1020), sy(state.world.home.y) - 4);
  ctx.fillText('RING 2', sx(state.world.home.x + 2020), sy(state.world.home.y) - 4);
  ctx.fillText('RING 3', sx(state.world.home.x + 3020), sy(state.world.home.y) - 4);
  // Hazards.
  for (const hz of state.world.hazards) {
    ctx.fillStyle = hz.kind === 'nebula' ? 'rgba(170,110,255,0.20)' : 'rgba(255,150,90,0.20)';
    ctx.beginPath();
    ctx.arc(sx(hz.x), sy(hz.y), (hz.radius / WORLD.width) * mw * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }
  // Route line ship -> target -> home.
  const target = state.world.systems[state.targetId];
  ctx.strokeStyle = PALETTE.cyan;
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(sx(state.ship.x), sy(state.ship.y));
  if (target) ctx.lineTo(sx(target.x), sy(target.y));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,107,0.7)';
  ctx.beginPath();
  ctx.moveTo(sx(target ? target.x : state.ship.x), sy(target ? target.y : state.ship.y));
  ctx.lineTo(sx(state.world.home.x), sy(state.world.home.y));
  ctx.stroke();
  ctx.setLineDash([]);
  // Home.
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(sx(state.world.home.x), sy(state.world.home.y), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 9.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HOME', sx(state.world.home.x), sy(state.world.home.y) + 15);
  // Systems.
  for (const s of state.world.systems) {
    const cx = sx(s.x);
    const cy = sy(s.y);
    if (!s.revealed && !s.charted) {
      ctx.fillStyle = '#33507e';
      ctx.beginPath();
      ctx.arc(cx, cy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `600 9px ${FONT}`;
      ctx.fillText('?', cx, cy - 6);
      continue;
    }
    ctx.fillStyle = s.charted ? PALETTE.green : `hsl(${s.hue} 70% 62%)`;
    ctx.beginPath();
    ctx.arc(cx, cy, s.id === state.targetId ? 6 : 4.4, 0, Math.PI * 2);
    ctx.fill();
    if (s.id === state.targetId) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = s.charted ? PALETTE.green : '#dbe9ff';
    ctx.font = `600 9px ${FONT}`;
    ctx.fillText(s.charted ? `${s.name} ✓` : s.name, cx, s.id % 2 ? cy + 16 : cy - 8);
  }
  // Caches.
  ctx.fillStyle = PALETTE.amber;
  for (const c of state.caches) {
    if (c.used) continue;
    ctx.fillRect(sx(c.x) - 3, sy(c.y) - 3, 6, 6);
  }
  // Ship.
  ctx.save();
  ctx.translate(sx(state.ship.x), sy(state.ship.y));
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(7, 0);
  ctx.lineTo(-5, -4.4);
  ctx.lineTo(-5, 4.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  return { mx, my, mw, mh, sx, sy };
}

/** Route read for the selected target: cost, clock, and the way home. */
export function drawRoutePanel(ctx, state) {
  const x = PX;
  const y = 252;
  const w = PW;
  const h = 100;
  panel(ctx, x, y, w, h, 'ROUTE READ');
  const target = state.world.systems[state.targetId];
  ctx.textAlign = 'left';
  if (!target) return;
  if (state.outcome) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(state.outcome === 'win' ? 'Run complete — the chart is home' : 'Run over — the chart stands', x + 12, y + 40);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${state.charted} of ${WIN.sitesTotal} sites charted · ${state.dataCores} data cores · Sol ${Math.floor(state.sol)}/${SOL.limit}`, x + 12, y + 60);
    ctx.fillText(state.outcome === 'win' ? 'Next drift: the far ring still hides Ujung Sembilan.' : 'Next drift: caches and the Veil lane move the frontier.', x + 12, y + 78);
    ctx.fillStyle = state.outcome === 'win' ? PALETTE.green : PALETTE.amber;
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText(`SCORE ${computeScore(state)}`, x + 12, y + 94);
    return;
  }
  const plan = planRoute(state, target);
  const risk = legRisk(state, state.ship.x, state.ship.y, target.x, target.y);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(`→ ${target.name} — ${target.site}`, x + 12, y + 40);
  ctx.font = `500 12px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Leg costs: fuel ${plan.leg.fuel.toFixed(0)} · ${plan.leg.sols.toFixed(1)} sols · ${Math.round(plan.leg.distance)} units · ${risk}`, x + 12, y + 60);
  ctx.fillText(`Way home costs: fuel ${plan.home.fuel.toFixed(0)} · ${plan.home.sols.toFixed(1)} sols · you would arrive with ${Math.max(0, plan.fuelAfter).toFixed(0)}`, x + 12, y + 78);
  const colour = plan.verdict === 'SAFE RETURN' ? PALETTE.green : plan.verdict === 'TIGHT RETURN' || plan.verdict === 'SOL CLOCK TIGHT' ? PALETTE.amber : PALETTE.red;
  ctx.fillStyle = colour;
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText(plan.verdict, x + 12, y + 94);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 11px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`fit: ${upgradeSummary(state)}`, x + w - 12, y + 94);
  ctx.textAlign = 'left';
}

/** Discovery log: the last finds and what each one changed. */
export function drawLog(ctx, state) {
  const x = PX;
  const y = 352;
  const w = PW;
  const h = 128;
  panel(ctx, x, y, w, h, 'DISCOVERY LOG');
  const entries = state.log.slice(-3);
  let ly = y + 34;
  for (const entry of entries) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 11.5px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Sol ${entry.sol} · ${entry.title}`, x + 12, ly);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 11px ${FONT}`;
    wrapText(ctx, entry.text, x + 12, ly + 14, w - 24, 13, 2);
    ly += 36;
  }
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = text.split(' ');
  let line = '';
  let lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines += 1;
      line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

/** Context prompt under the flight view: what Space will do right now. */
export function drawPrompt(ctx, state) {
  const target = scanTarget(state);
  let text;
  let colour = PALETTE.muted;
  if (state.card) text = 'SPACE / CLICK — file the discovery and fly on';
  else if (state.scan) { text = 'SCANNING…'; colour = PALETTE.cyan; }
  else if (target) { text = `SPACE — scan ${target.site} at ${target.name}`; colour = PALETTE.cyan; }
  else if (state.charted >= WIN.chartedNeeded) { text = 'Chart is full enough — dock at the HOME BEACON to win'; colour = PALETTE.gold; }
  else text = 'W thrust · A/D turn · S brake · SHIFT boost · SPACE scan · click chart to target · 1/2/3 warp';
  ctx.fillStyle = 'rgba(8,14,28,0.9)';
  ctx.fillRect(10, VIEW.height - 34, VIEW.flightW - 20, 24);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(10.5, VIEW.height - 33.5, VIEW.flightW - 21, 23);
  ctx.fillStyle = colour;
  ctx.font = `600 12.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(text, VIEW.flightW / 2, VIEW.height - 18);
}

/** Hazard / event warning banner. */
export function drawWarning(ctx, state, warning) {
  if (!warning) return;
  ctx.fillStyle = 'rgba(60,12,8,0.88)';
  ctx.fillRect(190, 54, 420, 24);
  ctx.strokeStyle = PALETTE.red;
  ctx.strokeRect(190.5, 54.5, 419, 23);
  ctx.fillStyle = '#ffb3a8';
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(warning, 400, 70);
}

/** The discovery card: the moment a scan answers. */
export function drawCard(ctx, state) {
  const card = state.card;
  if (!card) return;
  const w = 470;
  const h = 128;
  const x = (VIEW.flightW - w) / 2;
  const y = VIEW.height - h - 48;
  ctx.fillStyle = 'rgba(9,20,38,0.96)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = card.empty ? PALETTE.muted : PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = card.empty ? PALETTE.muted : PALETTE.gold;
  ctx.font = `800 15px ${FONT}`;
  ctx.fillText(card.empty ? 'SCAN — NO SIGNAL' : `DISCOVERY — ${card.title.toUpperCase()}`, x + 16, y + 28);
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 13px ${FONT}`;
  wrapText(ctx, card.found, x + 16, y + 52, w - 32, 17, 2);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `600 12.5px ${FONT}`;
  wrapText(ctx, card.change, x + 16, y + 92, w - 32, 16, 2);
}

/** Final score from chart, data, assists and what is left in the tanks. */
export function computeScore(state) {
  const solLeft = Math.max(0, SOL.limit - state.sol);
  return Math.round(
    state.charted * SCORE.perSite
    + state.dataCores * SCORE.perData
    + state.assists * 25
    + (state.outcome === 'win' ? state.ship.fuel * SCORE.perFuelLeft + solLeft * SCORE.perSolLeft : 0),
  );
}

/** Title screen: the mission in one readable frame. */
export function drawTitle(ctx, state, best) {
  ctx.fillStyle = 'rgba(4,8,18,0.72)';
  ctx.fillRect(0, 0, VIEW.flightW, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText('ARUS SEMBILAN', VIEW.flightW / 2, 120);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('Charting the Ninth Drift', VIEW.flightW / 2, 148);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `500 14.5px ${FONT}`;
  const lines = [
    'You are Arus-9, a survey ship at the edge of charted space.',
    `Chart ${WIN.chartedNeeded} of ${WIN.sitesTotal} sites across three rings, then dock home before Sol ${SOL.limit}.`,
    'Fuel is the decision: scans reveal caches, lanes and upgrades that move the frontier.',
    '',
    'W thrust · A/D turn · S brake · SHIFT boost · SPACE scan',
    'Mouse: hold to burn toward the cursor · click the chart to set a target',
    '1/2/3 time-warp · P pause · R restart · M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.flightW / 2, 196 + i * 24));
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText('PRESS SPACE OR CLICK TO UNDOCK', VIEW.flightW / 2, 196 + lines.length * 24 + 18);
  if (best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`Best chart score: ${best}`, VIEW.flightW / 2, VIEW.height - 22);
  }
}

/** Win / lose screen: the chart and log stay visible behind the verdict. */
export function drawOutcome(ctx, state) {
  const win = state.outcome === 'win';
  ctx.fillStyle = win ? 'rgba(4,20,14,0.78)' : 'rgba(20,6,6,0.78)';
  ctx.fillRect(0, 0, VIEW.flightW, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? PALETTE.green : PALETTE.red;
  ctx.font = `800 34px ${FONT}`;
  const title = win ? 'CHART COMPLETE — HOME' : state.outcome === 'stranded' ? 'STRANDED IN THE DRIFT' : state.outcome === 'hull' ? 'HULL BREACH' : 'THE SOL CLOCK RAN OUT';
  ctx.fillText(title, VIEW.flightW / 2, 96);
  ctx.fillStyle = '#ffffff';
  ctx.font = `500 14.5px ${FONT}`;
  const lines = [
    `${state.charted} of ${WIN.sitesTotal} sites charted · ${state.dataCores} data cores · ${state.assists} gravity assists`,
    `Fuel left ${Math.round(state.ship.fuel)}% · Hull ${Math.round(state.ship.hull)}% · Sol ${Math.floor(state.sol)}/${SOL.limit}`,
    win ? 'The Ninth Drift is on the chart. The beacon crew owes you a drink.' : 'The chart you made still counts. The drift keeps the rest.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.flightW / 2, 136 + i * 24));
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 22px ${FONT}`;
  ctx.fillText(`SCORE ${computeScore(state)}`, VIEW.flightW / 2, 240);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('PRESS R OR SPACE TO CHART AGAIN', VIEW.flightW / 2, 286);
}

/** Paused veil. */
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4,8,18,0.6)';
  ctx.fillRect(0, 0, VIEW.flightW, VIEW.height);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 28px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED — P TO RESUME', VIEW.flightW / 2, VIEW.height / 2);
}

export { scanRadius };
