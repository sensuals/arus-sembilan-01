# ARUS SEMBILAN — Charting the Ninth Drift

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sensuals/arus-sembilan-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![make.fun reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sensuals/arus-sembilan-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A space exploration game for the [make.fun space exploration bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

You are **Arus-9**, a survey ship at the edge of charted space. Twelve named systems sit in three rings around the home beacon, and the far rings pay double and triple salvage. Aim the scan cone, chart sites, then drop the rover: surface gathers, data spires, vent fields and far-ring relic vaults fill the hold. Sell salvage at a dock, bank credits, and refit — a crystal scanner, a drive block, Aegis plating, and the long tank that opens the far ring. Every leg is priced on the route card in two modes, cruise and burn, with the return verdict spelled out: HOME OK, TIGHT RETURN, or NO RETURN.

**Win:** chart 7 of 12 sites, then dock at the home beacon before Sol 30.
**Contracts:** recover 2 far-ring relics; bank 400 credits over the run.
**Lose:** run dry far from a cache, breach the hull in an asteroid field, nebula or vent plume, or let the sol clock expire. Runs end with a graded score breakdown.

## Controls

- **W / ↑** thrust · **A/D / ←/→** turn (drive the rover on the surface) · **S / ↓** brake · **Shift** boost
- **Space** scan in flight, hold to gather on the surface
- **E** descend to a charted surface / ascend back to orbit (3 fuel each way)
- **F** refit bay at a dock · **V** sell cargo · **1–6** buy refits in the bay
- **B** switch route mode (cruise / burn)
- **Mouse** hold to burn toward the cursor; click the star chart to set a target
- **Tab** cycle targets · **1/2/3** time-warp in flight · **P** pause · **R** restart · **M** mute

## Run it

Static files, no build step, no network:

```sh
node serve.ts   # then open http://localhost:8080
```

`?seed=N` fixes the chart layout. `?shot=cover|surface|shop|complete` stages the screenshot scenes.

## Structure

One task per file under `game/src/`: `config` (tuning), `random` (seeded mulberry32), `world` (twelve systems, hazards, run state), `ship` (thrust, drift, gravity, prediction), `route` (two-mode leg pricing and return verdicts), `scan` (cone, progress, answers), `discoveries` (effects, yields, log), `economy` (salvage, cargo, credits, refit bay, contracts), `surface` (rover, landing zones, gathers, relic vaults), `hazards` (asteroid and nebula wear), `sim` (one pure game step), `render` (flight and surface views), `hud` (resource bar, chart, route card, shop, graded outcome), `audio` (WebAudio synth), `input` (keyboard and mouse), `shots` (deterministic screenshot staging and the test expedition bot), `main` (loop and screens).

`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.

MIT licensed. Original idea, names, art and sound.
