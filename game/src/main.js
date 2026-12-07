// Boot and the one loop: fixed 1/60 steps under a scaled 1280x480 frame.
// Screens: title, play (flight, surface, refit bay), paused, outcome.
// ?shot= stages a screenshot scene, paints twice and flags __shotReady;
// ?seed= fixes the chart.
import { BEST_KEY, STEP, VIEW } from './config.js';
import { createAudio } from './audio.js';
import { SHOP_ITEMS, buyItem, dockNear, sellCargo } from './economy.js';
import { computeScore, drawBanner, drawCard, drawChart, drawLog, drawOutcome, drawPaused, drawPrompt, drawResourceBar, drawRoutePanel, drawShop, drawTitle, drawWarning } from './hud.js';
import { ACTION_CONFIRM, ACTION_DESCEND, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_ROUTE, ACTION_SCAN, ACTION_SELL, ACTION_SHOP, ACTION_TARGET_NEXT, createInput } from './input.js';
import { createRandom } from './random.js';
import { cameraFor, drawFlight, drawSurface } from './render.js';
import { stageShot } from './shots.js';
import { stepGame } from './sim.js';
import { createState, createWorld } from './world.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 90210;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
  canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage off: best lasts this visit */ }
}

function freshState() {
  return createState(createWorld(createRandom(seed)));
}

function drawAll(state, screen, best, warning) {
  ctx.fillStyle = '#04060f';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  if (state.mode === 'surface') drawSurface(ctx, state);
  else drawFlight(ctx, state);
  drawResourceBar(ctx, state);
  drawBanner(ctx, state);
  drawWarning(ctx, state, warning);
  drawChart(ctx, state);
  drawRoutePanel(ctx, state);
  drawLog(ctx, state);
  if (screen === 'title') drawTitle(ctx, state, best);
  else if (screen === 'paused') drawPaused(ctx);
  else if (screen === 'outcome') drawOutcome(ctx, state);
  else {
    drawShop(ctx, state);
    if (!state.shopOpen) drawCard(ctx, state);
    drawPrompt(ctx, state);
  }
}

if (shot) {
  const state = stageShot(shot, freshState());
  const screen = state.outcome ? 'outcome' : 'play';
  let painted = 0;
  function paint() {
    drawAll(state, screen, 0, state.ship.fuel <= 25 && !state.outcome ? 'LOW FUEL — PLAN THE WAY HOME' : null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  const audio = createAudio();
  const input = createInput(canvas);
  let state = freshState();
  let screen = 'title';
  let best = readBest();
  let warning = null;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) { status.textContent = message; }

  function startRun() {
    state = freshState();
    input.resetWarp();
    screen = 'play';
    warning = null;
    announce('Undocked. Chart 7 sites, bank salvage, come home before Sol 30.');
  }

  function endRun() {
    screen = 'outcome';
    const score = computeScore(state);
    if (score > best) { best = score; saveBest(best); }
    if (state.outcome === 'win') audio.win();
    else audio.lose();
    announce(`Run over: ${state.outcome}. Score ${score}.`);
  }

  function pickTargetFromChart(click) {
    const mx = VIEW.panelX + 14;
    const my = 30;
    const mw = VIEW.panelW - 28;
    const mh = 252 - 44;
    if (click.x < mx || click.x > mx + mw || click.y < my || click.y > my + mh) return false;
    const wx = ((click.x - mx) / mw) * 4400;
    const wy = ((click.y - my) / mh) * 2600;
    let bestId = -1;
    let bestD = Infinity;
    for (const s of state.world.systems) {
      const d = Math.hypot(s.x - wx, s.y - wy);
      if (d < bestD) { bestD = d; bestId = s.id; }
    }
    if (bestId >= 0 && bestD < 320) { state.targetId = bestId; return true; }
    return false;
  }

  let pendingScan = false;
  let pendingDescend = false;

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    const buy = input.takeBuy();
    if (actions & ACTION_MUTE) audio.toggleMute();
    if (screen === 'title' && (actions & ACTION_CONFIRM)) { audio.unlock(); startRun(); return; }
    if (screen === 'outcome' && (actions & (ACTION_RESTART | ACTION_CONFIRM))) { startRun(); return; }
    if (screen === 'play' && (actions & ACTION_PAUSE)) { screen = 'paused'; return; }
    if (screen === 'paused' && (actions & (ACTION_PAUSE | ACTION_CONFIRM))) { screen = 'play'; return; }
    if (screen !== 'play') return;
    if (actions & ACTION_RESTART) { startRun(); return; }
    if (state.shopOpen) {
      if (actions & ACTION_SHOP) { state.shopOpen = false; return; }
      if (actions & ACTION_SELL) {
        const gained = sellCargo(state);
        if (gained > 0) { audio.cache(); announce(`Cargo sold for ${gained} credits.`); }
        return;
      }
      if (buy >= 0 && SHOP_ITEMS[buy]) {
        const result = buyItem(state, SHOP_ITEMS[buy].id);
        if (result.ok) { audio.buy(); announce(`${result.reason} fitted.`); }
        else announce(`Cannot buy: ${result.reason}.`);
      }
      return;
    }
    if (actions & ACTION_ROUTE) state.routeMode = state.routeMode === 'cruise' ? 'burn' : 'cruise';
    if (actions & ACTION_SHOP && state.mode === 'flight' && dockNear(state)) { state.shopOpen = true; return; }
    if (actions & ACTION_DESCEND) pendingDescend = true;
    if (actions & ACTION_TARGET_NEXT) {
      const order = state.world.systems.filter((s) => !s.charted).map((s) => s.id);
      const idx = order.indexOf(state.targetId);
      state.targetId = order[(idx + 1) % order.length] ?? state.targetId;
    }
    if (click) {
      if (state.card) state.card = null;
      else pickTargetFromChart(click);
    }
    if ((actions & ACTION_SCAN) && state.card) state.card = null;
    else if (actions & ACTION_SCAN) pendingScan = true;
  }

  function step() {
    const cam = cameraFor(state);
    const flight = input.flight(cam);
    flight.scan = pendingScan;
    flight.descend = pendingDescend && state.mode === 'flight';
    flight.ascend = pendingDescend && state.mode === 'surface';
    flight.surface = input.surface();
    pendingScan = false;
    pendingDescend = false;
    const events = stepGame(state, flight, STEP);
    warning = events.warning;
    if (events.scanStarted) audio.scanPing();
    if (events.card) {
      if (events.card.empty) audio.emptyScan();
      else { audio.discovery(); announce(`Discovery: ${events.card.title}. ${events.card.change}`); }
    }
    if (events.cache) audio.cache();
    if (events.assist) audio.assist();
    if (events.descended) { audio.descend(); announce(`Rover down at ${state.surfaceSystem.name}.`); }
    if (events.ascended) { audio.descend(); announce('Back in orbit.'); }
    if (events.gathered > 0) audio.gather();
    if (events.spire) audio.discovery();
    if (events.relic) { audio.relic(); announce(`Relic recovered: ${state.relics} of 2.`); }
    audio.setThrust(state.mode === 'flight' && state.ship.thrusting, state.ship.boosting);
    if (state.ship.fuel <= 25 && state.ship.fuel > 0) audio.alarm(state.time);
    if (events.outcome) endRun();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === 'play' && !state.shopOpen) {
      const steps = Math.floor(accumulator / STEP) * input.warp;
      accumulator = 0;
      for (let i = 0; i < steps && screen === 'play'; i += 1) step();
    } else {
      accumulator = 0;
      audio.setThrust(false, false);
    }
    drawAll(state, screen, best, warning);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') screen = 'paused';
  });

  announce('Arus Sembilan. Press Space or click to undock.');
  requestAnimationFrame(frame);
}
