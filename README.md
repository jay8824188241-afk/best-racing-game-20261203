# best-racing-game-20261203

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/jay8824188241-afk/best-racing-game-20261203/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/jay8824188241-afk/best-racing-game-20261203/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Neon Ridge GP** — a complete top-down grand prix racer in the browser. Six cars, three laps of the Ridge circuit: a fast downhill sweep, a tight hairpin, an S-bend through the trees and a long final corner onto the start straight. Brake early or run wide onto the grass; hold the handbrake to drift; watch the pack — a gentle rubber band keeps all six cars in the fight to the flag.

- **Drive:** arrow keys or WASD; Space handbrake/drift; R restart; P pause
- **Mouse:** hold and move to steer toward the pointer (hold = throttle)
- **Touch:** on-screen steering and pedal buttons
- **Race:** countdown start lights, lap counter with best-lap timing, live position tower, minimap, speedometer, chequered finish line and a full classification at the flag
- **Feel:** drift smoke and skid marks, grass drag and dust, barrier scrapes with sparks and screen shake, synthesised engine audio (WebAudio, no audio files)

The game is plain static files under `game/` — no build step, no network requests, no libraries. Open `game/index.html` in desktop Chrome, or serve it:

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Hand in the entry (writes `out/` with the game, screenshots and dossier):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell and canvas
- `game/src/config.js` — tuning: laps, physics numbers, the six-car grid, palette
- `game/src/track.js` — the Ridge circuit spline, nearest-point queries, grid slots
- `game/src/car.js` — one car's physics step: grip, drift, grass, barrier, lap progress
- `game/src/ai.js` — rival drivers and the screenshot autopilot
- `game/src/race.js` — race state machine: lights, laps, positions, finish
- `game/src/render.js` — camera, circuit, cars, particles, HUD, minimap, results
- `game/src/input.js` — keyboard, mouse and touch controls
- `game/src/audio.js` — WebAudio engine, beeps and fanfare
- `game/src/shots.js` — deterministic `?shot=` screenshot scenes
- `game/src/main.js` — boot and the fixed-step main loop
- `main.ts` — hand-in program (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?ref=d1n6bjq8&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
