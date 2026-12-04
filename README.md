# ARUS SEMBILAN — Charting the Ninth Drift

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sensuals/arus-sembilan-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sensuals/arus-sembilan-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game for the [make.fun space exploration bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

You are **Arus-9**, a survey ship at the edge of charted space. Twelve named systems sit in three rings around the home beacon. Burn, drift, and slingshot past planets; scan sites to chart them and uncover discoveries — fuel caches, a crystal scanner, a salvaged drive, Aegis plating, and the Veil lane shortcut. Fuel and the Sol clock make every route a decision: the chart's route read prices each leg and tells you plainly whether you can still get home.

**Win:** chart 7 of 12 sites, then dock at the home beacon before Sol 30.
**Lose:** run dry far from a cache, breach the hull in an asteroid field or nebula, or let the sol clock expire.

## Controls

- **W / ↑** thrust · **A/D / ←/→** turn · **S / ↓** brake · **Shift** boost
- **Space** scan (or file a discovery card)
- **Mouse** hold to burn toward the cursor; click the star chart to set a target
- **Tab** cycle targets · **1/2/3** time-warp · **P** pause · **R** restart · **M** mute

## Run it

Static files, no build step, no network:

```sh
node serve.ts   # then open http://localhost:8080
```

`?seed=N` fixes the chart layout. `?shot=cover|scan|far|complete` stages the screenshot scenes.

## Structure

One task per file under `game/src/`: `config` (tuning), `random` (seeded mulberry32), `world` (twelve systems, hazards, run state), `ship` (thrust, drift, gravity, prediction), `route` (leg pricing and return safety), `scan` (pulse and answers), `discoveries` (effects and log), `hazards` (asteroid and nebula wear), `sim` (one pure game step), `render` (flight view), `hud` (chart, route read, log, screens), `audio` (WebAudio synth), `input` (keyboard and mouse), `shots` (deterministic screenshot staging), `main` (loop and screens).

`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.

MIT licensed. Original idea, names, art and sound.
