// The flight view at 1.7x zoom: Arus-9 large in the foreground, planets
// that fill the frame as places, the scan cone answering, and the route
// home always in sight. Surface mode swaps in the rover's side view.
import { FONT, PALETTE, SCAN, VIEW, ZOOM } from './config.js';
import { scanProgress, scanRadius } from './scan.js';
import { predictDrift } from './ship.js';
import { SURFACE_WIDTH } from './surface.js';
import { dist } from './world.js';

const FW = VIEW.flightW;
const FH = VIEW.height;

/** Camera centred on the ship at ZOOM, clamped to the charted space. */
export function cameraFor(state) {
  return { x: state.ship.x - FW / (2 * ZOOM), y: state.ship.y - FH / (2 * ZOOM), zoom: ZOOM };
}

function toScreen(cam, x, y) {
  return { x: (x - cam.x) * cam.zoom, y: (y - cam.y) * cam.zoom };
}

function onScreen(p, margin = 200) {
  return p.x > -margin && p.x < FW + margin && p.y > -margin && p.y < FH + margin;
}

/** Deep-space backdrop: nebula washes, two star layers, soft vignette. */
function drawBackdrop(ctx, state, cam) {
  const grad = ctx.createLinearGradient(0, 0, 0, FH);
  grad.addColorStop(0, '#0a1128');
  grad.addColorStop(0.55, PALETTE.space);
  grad.addColorStop(1, PALETTE.spaceDeep);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, FW, FH);
  for (const n of state.world.nebulae ?? []) {
    const p = toScreen(cam, n.x, n.y);
    const r = n.r * cam.zoom * 0.5;
    if (!onScreen(p, r)) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, r);
    g.addColorStop(0, `hsla(${n.hue} 80% 60% / 0.13)`);
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const layer of [0.35, 0.7]) {
    ctx.fillStyle = layer < 0.5 ? '#5f7fb8' : '#cfe4ff';
    for (const star of state.world.stars) {
      const x = ((star.x - cam.x * layer * cam.zoom) % (FW + 40) + FW + 40) % (FW + 40) - 20;
      const y = ((star.y - cam.y * layer * cam.zoom) % (FH + 40) + FH + 40) % (FH + 40) - 20;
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
    const hr = h.radius * cam.zoom;
    if (!onScreen(p, hr + 80)) continue;
    if (h.kind === 'nebula') {
      const g = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, hr);
      g.addColorStop(0, 'rgba(180,120,255,0.30)');
      g.addColorStop(0.6, 'rgba(120,80,220,0.16)');
      g.addColorStop(1, 'rgba(120,80,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,190,255,0.8)';
      ctx.font = `600 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('NEBULA VEIL', p.x, p.y - hr * 0.55);
    } else {
      ctx.strokeStyle = 'rgba(255,150,90,0.35)';
      ctx.setLineDash([6, 7]);
      ctx.beginPath();
      ctx.arc(p.x, p.y, hr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#9a7a5c';
      for (const rock of h.rocks) {
        const rx = p.x + rock.dx * hr;
        const ry = p.y + rock.dy * hr;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(rock.spin + state.time * 0.05);
        ctx.scale(cam.zoom, cam.zoom);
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
      ctx.fillText('ASTEROID FIELD', p.x, p.y - hr - 8);
    }
  }
}

/** One planet face: atmosphere glow, continents, ice caps, rings, terminator. */
function drawPlanet(ctx, state, s, p, zoom) {
  const r = s.planetR * zoom;
  // Atmosphere glow behind the disc.
  const glow = ctx.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, r * 1.5);
  glow.addColorStop(0, `hsla(${s.hue} 85% 65% / 0.35)`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r * 1.5, 0, Math.PI * 2);
  ctx.fill();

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
  // Continents: seeded landmasses in a shifted hue.
  ctx.fillStyle = `hsla(${(s.hue + 40) % 360} 60% 55% / 0.5)`;
  for (const c of s.continents ?? []) {
    ctx.beginPath();
    ctx.ellipse(p.x + c.dx * r, p.y + c.dy * r, c.rx * r, c.ry * r, c.rot, 0, Math.PI * 2);
    ctx.fill();
  }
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
  if (s.kind === 'ice') {
    ctx.fillStyle = 'rgba(240,250,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - r * 0.82, r * 0.5, r * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.84, r * 0.44, r * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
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
      ctx.moveTo(cx, cy - 9 * zoom);
      ctx.lineTo(cx + 5 * zoom, cy + 5 * zoom);
      ctx.lineTo(cx - 5 * zoom, cy + 5 * zoom);
      ctx.closePath();
      ctx.fill();
    }
  }
  // Ring shadow across the disc for ringed worlds.
  if (s.kind === 'ringed' || s.kind === 'gas') {
    ctx.fillStyle = 'rgba(0,0,10,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + r * 0.08, r * 1.02, r * 0.16, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  // Terminator: the night side, so the planet reads as a sphere.
  const shade = ctx.createLinearGradient(p.x - r, p.y, p.x + r, p.y);
  shade.addColorStop(0.45, 'rgba(0,0,10,0)');
  shade.addColorStop(1, 'rgba(0,0,10,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  ctx.restore();

  if (s.kind === 'ringed' || s.kind === 'gas') {
    ctx.strokeStyle = s.kind === 'ringed' ? 'rgba(190,255,220,0.8)' : 'rgba(230,210,255,0.55)';
    ctx.lineWidth = 4 * zoom;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.65, r * 0.42, -0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.6 * zoom;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 1.9, r * 0.5, -0.35, 0, Math.PI * 2);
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
    ctx.arc(p.x + r * 1.2, p.y, 3.4 * zoom, 0, Math.PI * 2);
    ctx.fill();
  }
  if (s.kind === 'belt') {
    ctx.fillStyle = '#b08a5e';
    for (let i = 0; i < 10; i += 1) {
      const a = (i / 10) * Math.PI * 2 + s.seedPhase;
      ctx.beginPath();
      ctx.arc(p.x + Math.cos(a) * r * 1.7, p.y + Math.sin(a) * r * 0.8, 4.5 * zoom, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Site ring and label: uncharted sites pulse, charted ones carry a check. */
function drawSiteMarker(ctx, state, s, p, zoom) {
  const r = s.planetR * zoom + 14;
  ctx.strokeStyle = s.charted ? PALETTE.green : PALETTE.cyan;
  ctx.globalAlpha = s.charted ? 0.75 : 0.55 + 0.35 * Math.sin(state.time * 3 + s.seedPhase);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 16px ${FONT}`;
  ctx.fillText(s.name, p.x, p.y - r - 18);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = s.charted ? PALETTE.green : PALETTE.muted;
  ctx.fillText(s.charted ? `${s.site} — charted ✓ · E DESCEND` : `${s.site} · RING ${['', 'I', 'II', 'III'][s.ring]} x${s.ring}`, p.x, p.y - r - 3);
}

/** The home beacon: dock ring, beacon light, and the way back made visible. */
function drawHome(ctx, state, cam) {
  const p = toScreen(cam, state.world.home.x, state.world.home.y);
  if (!onScreen(p, 260)) return;
  const z = cam.zoom;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 44 * z, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(p.x, p.y, 30 * z, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(p.x, p.y, (7 + 2 * Math.sin(state.time * 4)) * z, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('HOME BEACON', p.x, p.y - 56 * z);
  ctx.font = `500 11px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('dock with 7+ charted · F refit bay', p.x, p.y + 64 * z);
}

/** Fuel caches: amber canisters waiting where a discovery left them. */
function drawCaches(ctx, state, cam) {
  for (const c of state.caches) {
    if (c.used) continue;
    const p = toScreen(cam, c.x, c.y);
    if (!onScreen(p)) continue;
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(p.x - 7, p.y - 10, 14, 20);
    ctx.fillStyle = '#3a2403';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('F', p.x, p.y + 3.5);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(`FUEL +${c.amount}`, p.x, p.y - 17);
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
    ctx.arc(p.x, p.y, 2.8, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/** Render-only thrust particles: seeded by time so replays agree. */
function drawThrustParticles(ctx, state, cam) {
  const ship = state.ship;
  if (!ship.thrusting) return;
  const sp = toScreen(cam, ship.x, ship.y);
  const back = ship.angle + Math.PI;
  for (let i = 0; i < 14; i += 1) {
    const t = (state.time * 3 + i * 0.37) % 1;
    const spread = Math.sin(i * 12.9898) * 0.35;
    const len = (30 + t * 70) * (ship.boosting ? 1.4 : 1);
    const x = sp.x + Math.cos(back + spread) * len * t;
    const y = sp.y + Math.sin(back + spread) * len * t;
    ctx.globalAlpha = (1 - t) * 0.75;
    ctx.fillStyle = t < 0.3 ? '#fff3b0' : t < 0.65 ? '#ffb84f' : '#ff7a3c';
    ctx.beginPath();
    ctx.arc(x, y, 3.2 - t * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Arus-9: delta-wing survey ship with a sensor dome, plume and drift trail. */
function drawShip(ctx, state, cam) {
  const ship = state.ship;
  const p = toScreen(cam, ship.x, ship.y);
  ctx.strokeStyle = 'rgba(120,200,255,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ship.trail.forEach((t, i) => {
    const tp = toScreen(cam, t.x, t.y);
    if (i === 0) ctx.moveTo(tp.x, tp.y);
    else ctx.lineTo(tp.x, tp.y);
  });
  ctx.stroke();
  drawThrustParticles(ctx, state, cam);

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(ship.angle);
  ctx.scale(1.9, 1.9);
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
  ctx.fillStyle = PALETTE.cyan;
  ctx.beginPath();
  ctx.arc(8, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff6b5e';
  ctx.fillRect(-14, -2.5, 4, 5);
  ctx.restore();

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('ARUS-9', p.x, p.y - 52);
}

/** Scan cone toward the nose plus progress ring while a scan runs. */
function drawScanCone(ctx, state, cam) {
  const ship = state.ship;
  const p = toScreen(cam, ship.x, ship.y);
  const reach = scanRadius(state) * cam.zoom;
  const scanning = !!state.scan;
  ctx.fillStyle = scanning ? 'rgba(79,227,255,0.20)' : 'rgba(79,227,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.arc(p.x, p.y, reach, ship.angle - SCAN.coneRad, ship.angle + SCAN.coneRad);
  ctx.closePath();
  ctx.fill();
  if (!scanning) return;
  const frac = scanProgress(state);
  ctx.strokeStyle = PALETTE.cyan;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 34, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = `800 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`SCANNING ${Math.round(frac * 100)}%`, p.x, p.y + 62);
  const target = state.scan.targetId >= 0 ? state.world.systems[state.scan.targetId] : null;
  if (target) {
    const tp = toScreen(cam, target.x, target.y);
    ctx.strokeStyle = 'rgba(79,227,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(tp.x, tp.y);
    ctx.stroke();
  }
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
    if (d < 260) continue;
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
    if (!onScreen(p, 260)) continue;
    drawPlanet(ctx, state, s, p, cam.zoom);
    drawSiteMarker(ctx, state, s, p, cam.zoom);
  }
  drawCaches(ctx, state, cam);
  drawRouteAndDrift(ctx, state, cam);
  drawScanCone(ctx, state, cam);
  drawShip(ctx, state, cam);
  drawEdgeArrows(ctx, state);
  ctx.restore();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FW - 2, FH - 2);
  return cam;
}

/** Surface side view: terrain, rover, nodes, spires, vault, vents, LZ tags. */
export function drawSurface(ctx, state) {
  const surf = state.surface;
  const system = state.surfaceSystem;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, FW, FH);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, 0, 0, FH);
  sky.addColorStop(0, `hsl(${system.hue} 45% 12%)`);
  sky.addColorStop(0.7, `hsl(${system.hue} 40% 22%)`);
  sky.addColorStop(1, `hsl(${system.hue} 35% 16%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, FW, FH);
  // Planet overhead: a banded giant with a ring, cropped by the frame top.
  const px = FW * 0.82;
  const py = -55;
  const pr = 230;
  const pg = ctx.createRadialGradient(px - 70, py - 60, 30, px, py, pr);
  pg.addColorStop(0, `hsl(${system.hue} 70% 68%)`);
  pg.addColorStop(0.6, `hsl(${system.hue} 55% 46%)`);
  pg.addColorStop(1, `hsl(${system.hue} 45% 22%)`);
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, pr, 0, Math.PI * 2);
  ctx.clip();
  ctx.globalAlpha = 0.25;
  for (let i = -2; i <= 3; i += 1) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
    ctx.fillRect(px - pr, py + i * 52, pr * 2, 24);
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  ctx.strokeStyle = `hsla(${system.hue} 80% 75% / 0.7)`;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(px, py, pr * 1.55, pr * 0.36, -0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#cfe4ff';
  for (const star of state.world.stars.slice(0, 120)) {
    ctx.globalAlpha = 0.5;
    ctx.fillRect((star.x % FW), (star.y % 200), 1.6, 1.6);
  }
  ctx.globalAlpha = 1;

  const camX = Math.max(0, Math.min(SURFACE_WIDTH - FW, surf.rover.x - FW / 2));
  const sx = (x) => x - camX;
  // Distant ridge silhouette behind the terrain.
  ctx.fillStyle = `hsla(${system.hue} 35% 18% / 0.9)`;
  ctx.beginPath();
  ctx.moveTo(0, FH);
  for (let x = 0; x <= FW; x += 24) {
    const wx = camX * 0.5 + x;
    ctx.lineTo(x, 300 + Math.sin(wx * 0.011 + system.seedPhase) * 34 + Math.sin(wx * 0.004) * 22);
  }
  ctx.lineTo(FW, FH);
  ctx.closePath();
  ctx.fill();
  // Terrain.
  ctx.fillStyle = `hsl(${system.hue} 30% 26%)`;
  ctx.beginPath();
  ctx.moveTo(0, FH);
  for (let x = 0; x <= FW; x += 16) ctx.lineTo(x, surf.groundY(camX + x));
  ctx.lineTo(FW, FH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = `hsl(${system.hue} 55% 60%)`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= FW; x += 16) {
    const y = surf.groundY(camX + x);
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Landing zones with yield/hazard tags on a backing plate.
  ctx.textAlign = 'center';
  for (const z of surf.zones) {
    const x = sx(z.x);
    if (x < -80 || x > FW + 80) continue;
    const y = surf.groundY(z.x);
    ctx.strokeStyle = PALETTE.gold;
    ctx.strokeRect(x - 34, y - 6, 68, 6);
    ctx.strokeStyle = 'rgba(255,215,107,0.5)';
    ctx.beginPath();
    ctx.moveTo(x + 34, y - 4);
    ctx.lineTo(x + 78, y - 30);
    ctx.stroke();
    ctx.fillStyle = 'rgba(7,13,26,0.82)';
    ctx.fillRect(x + 36, y - 58, 88, 34);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(x + 36, y - 58, 88, 34);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(z.name, x + 80, y - 44);
    ctx.font = `600 10px ${FONT}`;
    ctx.fillStyle = z.yield === 'RICH' ? PALETTE.green : PALETTE.muted;
    ctx.fillText(`YIELD ${z.yield}`, x + 80, y - 31);
    ctx.fillStyle = z.hazard === 'VENTS' ? PALETTE.red : PALETTE.muted;
    ctx.fillText(z.hazard, x, y + 22);
  }
  // Vents.
  for (const v of surf.vents) {
    const x = sx(v.x);
    if (x < -80 || x > FW + 80) continue;
    const y = surf.groundY(v.x);
    const g = ctx.createLinearGradient(x, y, x, y - 135);
    g.addColorStop(0, 'rgba(255,107,94,0.7)');
    g.addColorStop(1, 'rgba(255,107,94,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 20, y);
    ctx.lineTo(x, y - 135 - 14 * Math.sin(state.time * 5 + v.x));
    ctx.lineTo(x + 20, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.red;
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText('VENT', x, y - 148);
  }
  // Salvage nodes.
  for (const n of surf.nodes) {
    if (n.taken) continue;
    const x = sx(n.x);
    if (x < -40 || x > FW + 40) continue;
    const y = surf.groundY(n.x);
    ctx.fillStyle = PALETTE.amber;
    ctx.beginPath();
    ctx.moveTo(x, y - 26);
    ctx.lineTo(x + 11, y - 4);
    ctx.lineTo(x - 11, y - 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(7,13,26,0.82)';
    ctx.fillRect(x - 40, y - 48, 80, 15);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText(`SALVAGE +${n.amount * system.ring}`, x, y - 37);
  }
  // Data spires.
  for (const n of surf.spires) {
    if (n.taken) continue;
    const x = sx(n.x);
    if (x < -40 || x > FW + 40) continue;
    const y = surf.groundY(n.x);
    ctx.fillStyle = PALETTE.cyan;
    ctx.fillRect(x - 3, y - 34, 6, 34);
    ctx.beginPath();
    ctx.arc(x, y - 40, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `700 10px ${FONT}`;
    ctx.fillText('DATA +1', x, y - 52);
  }
  // Relic vault.
  if (surf.vault && !surf.vault.taken) {
    const x = sx(surf.vault.x);
    if (x > -60 && x < FW + 60) {
      const y = surf.groundY(surf.vault.x);
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(x - 18, y - 30, 36, 30);
      ctx.fillStyle = PALETTE.gold;
      ctx.beginPath();
      ctx.arc(x, y - 15, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `800 11px ${FONT}`;
      ctx.fillText('RELIC VAULT', x, y - 40);
    }
  }
  // Rover.
  const rx = sx(surf.rover.x);
  const ry = surf.groundY(surf.rover.x);
  ctx.fillStyle = '#d7e6ff';
  ctx.fillRect(rx - 20, ry - 22, 40, 14);
  ctx.fillStyle = '#2b6cb0';
  ctx.fillRect(rx - 20, ry - 22, 40, 5);
  ctx.fillStyle = PALETTE.cyan;
  ctx.fillRect(rx + 6, ry - 34, 3, 12);
  ctx.beginPath();
  ctx.arc(rx + 7.5, ry - 37, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d1526';
  for (const wx of [-13, 0, 13]) {
    ctx.beginPath();
    ctx.arc(rx + wx, ry - 4, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 11px ${FONT}`;
  ctx.fillText('ARUS-9 ROVER', rx, ry - 86);
  // Gather progress.
  if (surf.gather) {
    const frac = surf.gather.t / 1.2;
    ctx.fillStyle = '#16233f';
    ctx.fillRect(rx - 30, ry - 66, 60, 8);
    ctx.fillStyle = PALETTE.amber;
    ctx.fillRect(rx - 30, ry - 66, 60 * frac, 8);
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `700 11px ${FONT}`;
    ctx.fillText(`GATHERING ${Math.round(frac * 100)}%`, rx, ry - 72);
  }
  // Header + message.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText(`${system.name} — ${system.site} · SURFACE`, 14, 66);
  ctx.font = `600 11.5px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`RING ${['', 'I', 'II', 'III'][system.ring]} x${system.ring} yield · A/D drive · hold SPACE gather · E ascend (3 fuel)`, 14, 84);
  if (surf.message) {
    ctx.fillStyle = PALETTE.amber;
    ctx.font = `800 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(surf.message, FW / 2, 112);
  }
  ctx.restore();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FW - 2, FH - 2);
}

export { dist };
