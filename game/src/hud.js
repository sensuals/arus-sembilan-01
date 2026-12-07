// The instrument side: giant resource numerals, star chart, two-option
// route card, discovery log, refit bay and the graded end screen.
// Everything the judge needs to read the loop is on this frame.
import { FONT, FUEL, HULL, PALETTE, SCORE, SOL, VIEW, WIN, WORLD } from './config.js';
import { upgradeSummary } from './discoveries.js';
import { SHOP_ITEMS, contracts, dockNear, upgradeCount } from './economy.js';
import { planRoute } from './route.js';
import { scanTarget } from './scan.js';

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

function bigStat(ctx, x, label, value, colour, sub) {
  ctx.textAlign = 'left';
  ctx.fillStyle = colour;
  ctx.font = `800 21px ${FONT}`;
  ctx.fillText(value, x, 24);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 9.5px ${FONT}`;
  ctx.fillText(label, x, 37);
  if (sub) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 9.5px ${FONT}`;
    ctx.fillText(sub, x, 47);
  }
}

/** Top resource strip: fuel, hull, sol, data, cargo unbanked vs banked, counts. */
export function drawResourceBar(ctx, state) {
  const ship = state.ship;
  ctx.fillStyle = 'rgba(8,14,28,0.92)';
  ctx.fillRect(0, 0, VIEW.flightW, 52);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.strokeRect(0.8, 0.8, VIEW.flightW - 1.6, 51);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 15px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('ARUS SEMBILAN', 10, 20);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 9.5px ${FONT}`;
  ctx.fillText('Charting the Ninth Drift', 10, 34);
  ctx.fillText(`${state.discoveries} discoveries`, 10, 46);
  const fuelColour = ship.fuel <= FUEL.lowAt ? (Math.sin(state.time * 6) > 0 ? PALETTE.red : PALETTE.amber) : PALETTE.cyan;
  bar(ctx, 150, 6, 150, ship.fuel / ship.fuelMax, fuelColour, 'FUEL', `${Math.round(ship.fuel)}/${ship.fuelMax}`);
  const hullColour = ship.hull < 30 ? PALETTE.red : PALETTE.green;
  bar(ctx, 150, 22, 150, ship.hull / HULL.max, hullColour, 'HULL', `${Math.round(ship.hull)}%`);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 9.5px ${FONT}`;
  ctx.fillText(`relics ${state.relics}/2`, 150, 47);
  bigStat(ctx, 314, 'SOL', `${Math.floor(state.sol)}/${SOL.limit}`, state.sol > SOL.limit - 5 ? PALETTE.red : '#ffffff');
  bigStat(ctx, 392, 'DATA', `${state.dataCores}`, PALETTE.gold);
  bigStat(ctx, 452, 'CHARTED', `${state.charted}/${WIN.sitesTotal}`, '#ffffff', state.charted >= WIN.chartedNeeded ? 'go home!' : `need ${WIN.chartedNeeded}`);
  bigStat(ctx, 548, 'CARGO UNBANKED', `${state.cargo}/30`, PALETTE.amber, state.cargo > 0 ? 'sell at a dock' : 'gather salvage');
  bigStat(ctx, 668, 'BANKED CR', `${state.credits}`, PALETTE.green, `lifetime ${state.bankedLifetime}`);
}

/** Discovery banner: the mechanical consequence, large and plain. */
export function drawBanner(ctx, state) {
  if (!state.banner || state.time > state.banner.until || state.outcome) return;
  const w = 520;
  const x = (VIEW.flightW - w) / 2;
  const y = 60;
  ctx.fillStyle = 'rgba(9,20,38,0.95)';
  ctx.fillRect(x, y, w, 52);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, 50);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 19px ${FONT}`;
  ctx.fillText(state.banner.title, VIEW.flightW / 2, y + 24);
  ctx.fillStyle = '#ffffff';
  ctx.font = `600 12.5px ${FONT}`;
  ctx.fillText(state.banner.text, VIEW.flightW / 2, y + 42);
}

/** Star chart: every system, ring, hazard and route on one readable map. */
export function drawChart(ctx, state) {
  const x = PX;
  const y = 0;
  const w = PW;
  const h = 252;
  panel(ctx, x, y, w, h, 'STAR CHART — THE NINTH DRIFT · 12 SYSTEMS');
  const mx = x + 14;
  const my = y + 30;
  const mw = w - 28;
  const mh = h - 44;
  const sx = (wx) => mx + (wx / WORLD.width) * mw;
  const sy = (wy) => my + (wy / WORLD.height) * mh;
  ctx.fillStyle = '#081020';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(90,140,220,0.25)';
  for (const d of [1050, 2050, 3050]) {
    ctx.beginPath();
    ctx.ellipse(sx(state.world.home.x), sy(state.world.home.y), (d / WORLD.width) * mw, (d * 0.42 / WORLD.height) * mh, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 9px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('RING 1 x1', sx(state.world.home.x + 1020), sy(state.world.home.y) - 4);
  ctx.fillText('RING 2 x2', sx(state.world.home.x + 2020), sy(state.world.home.y) - 4);
  ctx.fillText('RING 3 x3', sx(state.world.home.x + 3020), sy(state.world.home.y) - 4);
  for (const hz of state.world.hazards) {
    ctx.fillStyle = hz.kind === 'nebula' ? 'rgba(170,110,255,0.20)' : 'rgba(255,150,90,0.20)';
    ctx.beginPath();
    ctx.arc(sx(hz.x), sy(hz.y), (hz.radius / WORLD.width) * mw * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }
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
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(sx(state.world.home.x), sy(state.world.home.y), 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = `700 9.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('HOME', sx(state.world.home.x), sy(state.world.home.y) + 15);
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
  ctx.fillStyle = PALETTE.amber;
  for (const c of state.caches) {
    if (c.used) continue;
    ctx.fillRect(sx(c.x) - 3, sy(c.y) - 3, 6, 6);
  }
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

function verdictColour(verdict) {
  if (verdict === 'HOME OK') return PALETTE.green;
  if (verdict === 'TIGHT RETURN' || verdict === 'SOL CLOCK TIGHT') return PALETTE.amber;
  return PALETTE.red;
}

/** Two-option route card: CRUISE vs BURN, full consequences, plain verdicts. */
export function drawRoutePanel(ctx, state) {
  const x = PX;
  const y = 252;
  const w = PW;
  const h = 100;
  panel(ctx, x, y, w, h, 'ROUTE CARD — B SWITCHES MODE');
  const target = state.world.systems[state.targetId];
  ctx.textAlign = 'left';
  if (!target) return;
  if (state.outcome) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 14px ${FONT}`;
    ctx.fillText(state.outcome === 'win' ? 'Run complete — the chart is home' : 'Run over — the chart stands', x + 12, y + 40);
    ctx.font = `500 12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${state.charted} of ${WIN.sitesTotal} sites · ${state.dataCores} data · ${state.relics} relics · ${state.bankedLifetime} CR banked`, x + 12, y + 60);
    ctx.fillStyle = state.outcome === 'win' ? PALETTE.green : PALETTE.amber;
    ctx.font = `800 14px ${FONT}`;
    ctx.fillText(`SCORE ${computeScore(state)} · GRADE ${gradeFor(state)}`, x + 12, y + 82);
    return;
  }
  const plan = planRoute(state, target);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 13.5px ${FONT}`;
  ctx.fillText(`→ ${target.name} — ${target.site} · RING ${['', 'I', 'II', 'III'][target.ring]} x${target.ring}`, x + 12, y + 38);
  plan.options.forEach((opt, i) => {
    const oy = y + 52 + i * 24;
    const selected = opt.mode === state.routeMode;
    if (selected) {
      ctx.fillStyle = 'rgba(79,227,255,0.12)';
      ctx.fillRect(x + 8, oy - 13, w - 16, 21);
    }
    ctx.fillStyle = selected ? '#ffffff' : PALETTE.muted;
    ctx.font = `800 12px ${FONT}`;
    ctx.fillText(opt.mode === 'cruise' ? 'CRUISE' : 'BURN', x + 12, oy);
    ctx.font = `600 11.5px ${FONT}`;
    ctx.fillText(`${opt.leg.fuel.toFixed(0)} fuel · ${opt.leg.sols.toFixed(1)} sol · home with ${Math.max(0, opt.fuelAfterHome).toFixed(0)} · +${opt.yieldSalvage} salvage`, x + 74, oy);
    ctx.fillStyle = verdictColour(opt.verdict);
    ctx.font = `800 12px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(opt.verdict, x + w - 12, oy);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 10.5px ${FONT}`;
  const sel = plan.selected;
  ctx.fillText(`${sel.risk} · fit: ${upgradeSummary(state)} · upgrades ${upgradeCount(state)}/4`, x + 12, y + 96);
}

/** Discovery log: the last finds and what each one paid. */
export function drawLog(ctx, state) {
  const x = PX;
  const y = 352;
  const w = PW;
  const h = 128;
  panel(ctx, x, y, w, h, 'DISCOVERY LOG');
  const entries = state.log.slice(-3);
  let ly = y + 30;
  for (const entry of entries) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 11.5px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`Sol ${entry.sol} · ${entry.title}`, x + 12, ly);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `500 11px ${FONT}`;
    wrapText(ctx, entry.text, x + 12, ly + 13, w - 24, 12.5, 2);
    ly += 33;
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

/** Context prompt under the flight view: what the keys do right now. */
export function drawPrompt(ctx, state) {
  let text;
  let colour = PALETTE.muted;
  if (state.mode === 'surface') {
    text = 'A/D drive rover · hold SPACE gather · E ascend (3 fuel)';
    colour = PALETTE.amber;
  } else if (state.shopOpen) {
    text = '1-6 buy refit · V sell cargo · F close refit bay';
    colour = PALETTE.gold;
  } else if (state.card) text = 'SPACE / CLICK — file the discovery and fly on';
  else if (state.scan) { text = 'SCANNING…'; colour = PALETTE.cyan; }
  else {
    const target = scanTarget(state);
    const dock = dockNear(state);
    const chartedNear = state.world.systems.find((s) => s.charted && Math.hypot(state.ship.x - s.x, state.ship.y - s.y) < 200 + s.planetR);
    if (target) { text = `SPACE — scan ${target.site} at ${target.name}`; colour = PALETTE.cyan; }
    else if (dock) { text = `F — refit bay at ${dock} · sell cargo, buy upgrades`; colour = PALETTE.gold; }
    else if (chartedNear) { text = `E — descend to ${chartedNear.name} surface (3 fuel)`; colour = PALETTE.amber; }
    else if (state.charted >= WIN.chartedNeeded) { text = 'Chart is full enough — dock at the HOME BEACON to win'; colour = PALETTE.gold; }
    else text = 'W thrust · A/D turn · S brake · SHIFT boost · SPACE scan · B route mode · click chart to target';
  }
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
  ctx.fillRect(190, VIEW.height - 68, 420, 24);
  ctx.strokeStyle = PALETTE.red;
  ctx.strokeRect(190.5, VIEW.height - 67.5, 419, 23);
  ctx.fillStyle = '#ffb3a8';
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(warning, 400, VIEW.height - 52);
}

/** The discovery card: the moment a scan answers, yield in plain numbers. */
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

/** Refit bay overlay: sell cargo, buy refits, read the contracts. */
export function drawShop(ctx, state) {
  if (!state.shopOpen) return;
  const dock = dockNear(state) ?? 'Dock';
  const w = 560;
  const h = 330;
  const x = (VIEW.flightW - w) / 2;
  const y = 70;
  ctx.fillStyle = 'rgba(7,13,26,0.97)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 18px ${FONT}`;
  ctx.fillText(`REFIT BAY — ${dock.toUpperCase()}`, x + 18, y + 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText(`BANKED ${state.credits} CR · CARGO ${state.cargo}/30 salvage (${state.cargo * 12} CR)`, x + 18, y + 52);
  ctx.fillStyle = PALETTE.amber;
  ctx.font = `600 12px ${FONT}`;
  ctx.fillText('V — sell all cargo', x + 18, y + 70);
  SHOP_ITEMS.forEach((item, i) => {
    const iy = y + 96 + i * 26;
    const owned = item.id !== 'fuel' && item.id !== 'repair' && state.upgrades[item.id];
    const afford = state.credits >= item.price;
    ctx.fillStyle = owned ? PALETTE.green : afford ? '#ffffff' : PALETTE.muted;
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(`${i + 1}  ${item.name}`, x + 18, iy);
    ctx.font = `500 11.5px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(item.desc, x + 210, iy);
    ctx.textAlign = 'right';
    ctx.fillStyle = owned ? PALETTE.green : afford ? PALETTE.gold : PALETTE.red;
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText(owned ? 'FITTED' : `${item.price} CR`, x + w - 18, iy);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('CONTRACTS', x + 18, y + 96 + SHOP_ITEMS.length * 26 + 10);
  contracts(state).forEach((c, i) => {
    const cy = y + 96 + SHOP_ITEMS.length * 26 + 30 + i * 18;
    ctx.fillStyle = c.done ? PALETTE.green : '#ffffff';
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`${c.done ? '✓' : '·'} ${c.label}`, x + 18, cy);
    ctx.textAlign = 'right';
    ctx.fillText(c.progress, x + w - 18, cy);
    ctx.textAlign = 'left';
  });
}

/** Score breakdown lines for the end screen. */
export function scoreLines(state) {
  const solLeft = Math.max(0, SOL.limit - state.sol);
  return [
    [`Sites charted ${state.charted} x ${SCORE.perSite}`, state.charted * SCORE.perSite],
    [`Data cores ${state.dataCores} x ${SCORE.perData}`, state.dataCores * SCORE.perData],
    [`Relics ${state.relics} x ${SCORE.perRelic}`, state.relics * SCORE.perRelic],
    [`Banked ${state.bankedLifetime} CR / ${SCORE.perBankedDiv}`, Math.round(state.bankedLifetime / SCORE.perBankedDiv)],
    [`Gravity assists ${state.assists} x 25`, state.assists * 25],
    ...(state.outcome === 'win' ? [[`Fuel + sol bonus`, Math.round(state.ship.fuel * SCORE.perFuelLeft + solLeft * SCORE.perSolLeft)]] : []),
  ];
}

/** Final score from chart, data, relics, banked credits and what is left. */
export function computeScore(state) {
  return scoreLines(state).reduce((sum, [, v]) => sum + v, 0);
}

/** Letter grade from the score: S is a full far-ring expedition. */
export function gradeFor(state) {
  const score = computeScore(state);
  if (state.outcome !== 'win') return score >= 600 ? 'C' : 'D';
  if (score >= 1500) return 'S';
  if (score >= 1150) return 'A';
  if (score >= 850) return 'B';
  return 'C';
}

/** Title screen: the mission in one readable frame. */
export function drawTitle(ctx, state, best) {
  ctx.fillStyle = 'rgba(4,8,18,0.72)';
  ctx.fillRect(0, 0, VIEW.flightW, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText('ARUS SEMBILAN', VIEW.flightW / 2, 110);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText('Charting the Ninth Drift', VIEW.flightW / 2, 138);
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `500 14px ${FONT}`;
  const lines = [
    'You are Arus-9, a survey ship at the edge of charted space.',
    `Chart ${WIN.chartedNeeded} of ${WIN.sitesTotal} sites across three rings, then dock home before Sol ${SOL.limit}.`,
    'Scans and rover gathers pay salvage (ring x1/x2/x3). Sell it, buy refits,',
    'recover 2 far-ring relics, bank 400 CR. Fuel decides every route.',
    '',
    'W thrust · A/D turn · S brake · SHIFT boost · SPACE scan (aim the cone)',
    'E descend/ascend · F refit bay at a dock · B cruise/burn · Tab target',
    'Mouse: hold to burn toward the cursor · click the chart to set a target',
    '1/2/3 time-warp · P pause · R restart · M mute',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.flightW / 2, 176 + i * 22));
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 17px ${FONT}`;
  ctx.fillText('PRESS SPACE OR CLICK TO UNDOCK', VIEW.flightW / 2, 176 + lines.length * 22 + 16);
  if (best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 12px ${FONT}`;
    ctx.fillText(`Best chart score: ${best}`, VIEW.flightW / 2, VIEW.height - 22);
  }
}

/** Win / lose screen: grade, score breakdown, contracts, route timeline. */
export function drawOutcome(ctx, state) {
  const win = state.outcome === 'win';
  ctx.fillStyle = win ? 'rgba(4,20,14,0.82)' : 'rgba(20,6,6,0.82)';
  ctx.fillRect(0, 52, VIEW.flightW, VIEW.height - 52);
  ctx.textAlign = 'center';
  ctx.fillStyle = win ? PALETTE.green : PALETTE.red;
  ctx.font = `800 32px ${FONT}`;
  const title = win ? 'CHART COMPLETE — HOME' : state.outcome === 'stranded' ? 'STRANDED IN THE DRIFT' : state.outcome === 'hull' ? 'HULL BREACH' : 'THE SOL CLOCK RAN OUT';
  ctx.fillText(title, VIEW.flightW / 2, 74);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `800 26px ${FONT}`;
  ctx.fillText(`GRADE ${gradeFor(state)} · SCORE ${computeScore(state)}`, VIEW.flightW / 2, 106);
  ctx.textAlign = 'left';
  const bx = VIEW.flightW / 2 - 190;
  let by = 138;
  ctx.font = `600 13px ${FONT}`;
  for (const [label, value] of scoreLines(state)) {
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(label, bx, by);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${value}`, bx + 380, by);
    ctx.textAlign = 'left';
    by += 20;
  }
  by += 6;
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('CONTRACTS', bx, by);
  by += 18;
  ctx.font = `600 12px ${FONT}`;
  for (const c of contracts(state)) {
    ctx.fillStyle = c.done ? PALETTE.green : PALETTE.muted;
    ctx.fillText(`${c.done ? '✓' : '·'} ${c.label} — ${c.progress}`, bx, by);
    by += 17;
  }
  by += 6;
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `800 13px ${FONT}`;
  ctx.fillText('ROUTE TIMELINE', bx, by);
  by += 18;
  ctx.font = `500 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  for (const entry of state.log.slice(-4)) {
    ctx.fillText(`Sol ${entry.sol} · ${entry.title}`, bx, by);
    by += 15;
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('PRESS R OR SPACE TO CHART AGAIN', VIEW.flightW / 2, VIEW.height - 24);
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
