// The flight view: Arus-9 large at centre, planets that read as places, the
// drift prediction in risk colours, and the route home always in sight.
import { FONT, PALETTE, SCAN, VIEW } from './config.js';
import { predictDrift } from './ship.js';
import { scanRadius } from './scan.js';
import { dist } from './world.js';

const FW = VIEW.flightW;
const FH = VIEW.height;

/** Camera centred on the ship, clamped to the charted space. */
export function cameraFor(state) {
  return { x: state.ship.x - FW / 2, y: state.ship.y - FH / 2 };
}

function toScreen(cam, x, y) {
  return { x: x - cam.x, y: y - cam.y };
}

function onScreen(p, margin = 140) {
  return p.x > -margin && p.x < FW + margin && p.y > -margin && p.y < FH + margin;
}

/** Deep-space backdrop: two star layers with parallax and a soft vignette. */
function drawBackdrop(ctx, state, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, FH);
  grad.addColorStop(0, '#0a1128');
  grad.addColorStop(0.55, PALETTE.space);
  grad.addColorStop(1, PALETTE.spaceDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FW, FH);
  for (const layer of [0.35, 0.7]) {
    ctx.fillStyle = layer < 0.5 ? '#5f7fb8' : '#cfe4ff';
    for (const star of state.world.stars) {
      const x = ((star.x - cam.x * layer) % (FW + 40) + FW + 40) % (FW + 40) - 20;
      const y = ((star.y - cam.y * layer) % (FH + 40) + FH + 40) % (FH + 40) - 20;
      const tw = 0.55 + 0.45 * Math.sin(state.time * 1.7 + star.tw);
      ctx.globalAlpha = tw * (layer < 0.5 ? 0.5 : 0.9);
      ctx.beginPath();
      ctx.arc(x, y, star.r * layer + 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

/** Nebula veils and asteroid fields, drawn as places the pilot must respect. */
function drawHazards(ctx, state, cam) {
  for (const h of state.world.hazards) {
    const p = toScreen(cam, h.x, h.y);
    if (!onScreen(p, h.radius + 80)) continue;
    if (h.kind === 'nebula') {
      const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, h.radius);
      g.addColorStop(0, 'rgba(180,120,255,0.30)');
      g.addColorStop(0.6, 'rgba(120,80,220,0.16)');
      g.addColorStop(1, 'rgba(120,80,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,190,255,0.8)';
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('NEBULA VEIL', p.x, p.y - h.radius * 0.55);
    } else {
      ctx.strokeStyle = 'rgba(255,150,90,0.35)';
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, h.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#9a7a5c';
      for (const rock of h.rocks) {
        const rx = p.x + rock.dx * h.radius;
        const ry = p.y + rock.dy * h.radius;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rock.spin + state.time * 0.05);
        ctx.beginPath();
        ctx.moveTo(-rock.r, 0);
        ctx.lineTo(0, -rock.r * 0.8);
        ctx.lineTo(rock.r, -rock.r * 0.3);
        ctx.lineTo(rock.r * 0.6, rock.r * 0.7);
        ctx.lineTo(-rock.r * 0.5, rock.r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(255,190,130,0.85)';
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('ASTEROID FIELD', p.x, p.y - h.radius - 8);
    }
  }
}

/** One planet face: lit disc, terminator shade, and a feature per kind. */
function drawPlanet(ctx, state, s, p) {
  const r = s.planetR;
  const base = `hsl(${s.hue} 55% 46%)`;
  const light = `hsl(${s.hue} 70% 68%)`;
  const dark = `hsl(${s.hue} 45% 20%)`;
  const g = ctx.createRadialGradient(p.x - r * 0.4, p.y - r * 0.4, r * 0.15, p.x, p.y, r * 1.05);
  g.addColorStop(0, light);
  g.addColorStop(0.55, base);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.clip();
  if (s.kind === 'gas' || s.kind === 'storm' || s.kind === 'rust') {
    ctx.globalAlpha = 0.28;
    for (let i = -2; i <= 2; i += 1) {
      ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
      ctx.fillRect(p.x - r, p.y + i * r * 0.34 + Math.sin(state.time * 0.3 + s.seedPhase + i) * 2, r * 2, r * 0.16);
    }
    ctx.globalAlpha = 1;
  }
  if (s.kind === 'storm') {
    ctx.strokeStyle = 'rgba(255,240,200,0.75)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(p.x + r * 0.18, p.y + r * 0.1, r * 0.3, state.time * 0.6, state.time * 0.6 + 4.2);
    ctx.stroke();
  }
  if (s.kind === 'ice' || s.kind === 'dark' || s.kind === 'methane') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (const c of s.craters) {
      ctx.beginPath();
      ctx.arc(p.x + c.dx * r, p.y + c.dy * r, c.r * r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (s.kind === 'methane') {
    ctx.fillStyle = 'rgba(190,255,240,0.35)';
    ctx.beginPath();
    ctx.ellipse(p.x - r * 0.2, p.y + r * 0.25, r * 0.55, r * 0.2, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.kind === 'crystal') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (const c of s.craters) {
      const cx = p.x + c.dx * r;
      const cy = p.y + c.dy * r;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx + 5, cy + 5);
      ctx.lineTo(cx - 5, cy + 5);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Terminator: the night side, so the planet reads as a sphere.
  const shade = ctx.createLinearGradient(p.x - r, p.y, p.x + r, p.y);
  shade.addColorStop(0.45, 'rgba(0,0,10,0)');
  shade.addColorStop(1, 'rgba(0,0,10,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  ctx.restore();

  if (s.kind === 'ringed') {
    ctx.strokeStyle = 'rgba(190,255,220,0.75)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.65, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (s.kind === 'station' || s.kind === 'wreck') {
    ctx.strokeStyle = '#d7e6ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x - r * 1.2, p.y);
    ctx.lineTo(p.x + r * 1.2, p.y);
    ctx.moveTo(p.x, p.y - r * 0.7);
    ctx.lineTo(p.x, p.y + r * 0.7);
    ctx.stroke();
    ctx.fillStyle = '#ffd76b';
    ctx.beginPath();
    ctx.arc(p.x + r * 1.2, p.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.kind === 'belt') {
    ctx.fillStyle = '#b08a5e';
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + s.seedPhase;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * 1.7, p.y + Math.sin(a) * r * 0.8, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Site ring and label: uncharted sites pulse, charted ones carry a check. */
function drawSiteMarker(ctx, state, s, p) {
  const r = s.planetR + 12;
  ctx.strokeStyle = s.charted ? PALETTE.green : PALETTE.cyan;
  ctx.globalAlpha = s.charted ? 0.75 : 0.55 + 0.35 * Math.sin(state.time * 3 + s.seedPhase);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText(s.name, p.x, p.y - r - 16);
  ctx.font = `500 11.5px ${FONT}`;
  ctx.fillStyle = s.charted ? PALETTE.green : PALETTE.muted;
  ctx.fillText(s.charted ? `${s.site} — charted ✓` : s.site, p.x, p.y - r - 2);
}

/** The home beacon: dock ring, beacon light, and the way back made visible. */
function drawHome(ctx, state, cam) {
  const p = toScreen(cam, state.world.home.x, state.world.home.y);
  if (!onScreen(p, 220)) return;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 30, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 7 + 2 * Math.sin(state.time * 4), 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `700 13px ${FONT}`;
  ctx.fillText('HOME BEACON', p.x, p.y - 56);
  ctx.font = `500 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('dock here with 7+ charted', p.x, p.y + 62);
}

/** Fuel caches: amber canisters waiting where a discovery left them. */
function drawCaches(ctx, state, cam) {
  for (const c of state.caches) {
    if (c.used) continue;
    const p = toScreen(cam, c.x, c.y);
    if (!onScreen(p)) continue;
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(p.x - 6, p.y - 9, 12, 18);
    ctx.fillStyle = '#3a2403';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('F', p.x, p.y + 3.5);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `600 10.5px ${FONT}`;
    ctx.fillText(`FUEL +${c.amount}`, p.x, p.y - 16);
  }
}

/** Route line to the selected target, plus the drift prediction dots. */
function drawRouteAndDrift(ctx, state, cam) {
  const ship = state.ship;
  const sp = toScreen(cam, ship.x, ship.y);
  const target = state.world.systems[state.targetId];
  if (target && !target.charted) {
    const tp = toScreen(cam, target.x, target.y);
    ctx.strokeStyle = 'rgba(79,227,255,0.55)';
    ctx.setLineDash([3, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sp.x, sp.y);
    ctx.lineTo(tp.x, tp.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const drift = predictDrift(state);
  const colour = drift.risk === 'hit' ? PALETTE.red : drift.risk === 'bend' ? PALETTE.amber : PALETTE.cyan;
  ctx.fillStyle = colour;
  drift.points.forEach((pt, i) => {
    const p = toScreen(cam, pt.x, pt.y);
    ctx.globalAlpha = Math.max(0.15, 0.9 - i * 0.045);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/** Arus-9: delta-wing survey ship with a sensor dome, plume and drift trail. */
function drawShip(ctx, state, cam) {
  const ship = state.ship;
  const p = toScreen(cam, ship.x, ship.y);
  // Drift trail.
  ctx.strokeStyle = 'rgba(120,200,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ship.trail.forEach((t, i) => {
    const tp = toScreen(cam, t.x, t.y);
    if (i === 0) ctx.moveTo(tp.x, tp.y);
    else ctx.lineTo(tp.x, tp.y);
  });
  ctx.stroke();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.55, 1.55);
  if (ship.thrusting) {
    const flame = ship.boosting ? 40 : 28;
    const flicker = 1 + 0.25 * Math.sin(state.time * 40);
    const g = ctx.createLinearGradient(-14, 0, -14 - flame * flicker, 0);
    g.addColorStop(0, '#fff3b0');
    g.addColorStop(0.4, '#ffb84f');
    g.addColorStop(1, 'rgba(255,90,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-13, -6);
    ctx.lineTo(-14 - flame * flicker, 0);
    ctx.lineTo(-13, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Delta wings.
  ctx.fillStyle = '#2b6cb0';
  ctx.beginPath();
  ctx.moveTo(6, -4);
  ctx.lineTo(-16, -22);
  ctx.lineTo(-10, -3);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(6, 4);
  ctx.lineTo(-16, 22);
  ctx.lineTo(-10, 3);
  ctx.closePath();
  ctx.fill();
  // Hull.
  const hull = ctx.createLinearGradient(0, -9, 0, 9);
  hull.addColorStop(0, '#eaf4ff');
  hull.addColorStop(0.5, '#9fc6ee');
  hull.addColorStop(1, '#5b84b8');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(6, -8);
  ctx.lineTo(-14, -6);
  ctx.lineTo(-14, 6);
  ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();
  // Sensor dome.
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.arc(8, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff6b5e';
  ctx.fillRect(-14, -2.5, 4, 5);
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('ARUS-9', p.x, p.y - 42);
}

/** Expanding scan pulse while a scan runs. */
function drawScanPulse(ctx, state, cam) {
  if (!state.scan) return;
  const p = toScreen(cam, state.scan.x, state.scan.y);
  const frac = state.scan.t / SCAN.pulseSeconds;
  const r = 20 + frac * scanRadius(state);
  ctx.strokeStyle = PALETTE.cyan;
  ctx.globalAlpha = 1 - frac * 0.55;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Edge arrows: target cyan, home gold when the chart is full enough. */
function drawEdgeArrows(ctx, state) {
  const ship = state.ship;
  const marks = [];
  const target = state.world.systems[state.targetId];
  if (target && !target.charted) marks.push({ x: target.x, y: target.y, colour: PALETTE.cyan, label: target.name });
  if (state.charted >= 7) marks.push({ x: state.world.home.x, y: state.world.home.y, colour: PALETTE.gold, label: 'HOME' });
  for (const m of marks) {
    const dx = m.x - ship.x;
    const dy = m.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 380) continue;
    const angle = Math.atan2(dy, dx);
    const ex = FW / 2 + Math.cos(angle) * (FW / 2 - 46);
    const ey = FH / 2 + Math.sin(angle) * (FH / 2 - 40);
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(angle);
    ctx.fillStyle = m.colour;
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -7);
    ctx.lineTo(-8, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = m.colour;
    ctx.font = `600 10.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${m.label} ${Math.round(d)}`, ex, ey + 20);
  }
}

/** Paint the whole flight view for one frame. */
export function drawFlight(ctx, state) {
  const cam = cameraFor(state);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FW, FH);
  ctx.clip();
  drawBackdrop(ctx, state, cam);
  drawHazards(ctx, state, cam);
  drawHome(ctx, state, cam);
  for (const s of state.world.systems) {
    const p = toScreen(cam, s.x, s.y);
    if (!onScreen(p, 150)) continue;
    drawPlanet(ctx, state, s, p);
    drawSiteMarker(ctx, state, s, p);
  }
  drawCaches(ctx, state, cam);
  drawRouteAndDrift(ctx, state, cam);
  drawScanPulse(ctx, state, cam);
  drawShip(ctx, state, cam);
  drawEdgeArrows(ctx, state);
  ctx.restore();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FW - 2, FH - 2);
  return cam;
}

export { dist };
