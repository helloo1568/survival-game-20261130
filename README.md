# Emberfall — Survive the Ashen Wilds

A complete, original 2D survival game for make.fun's "Make the best survival game" bounty. It runs offline in a desktop browser from its own static files — no network requests, no libraries, no build step.

## Play

Open `game/index.html` in desktop Chrome (serve `game/` from any static server, e.g. `node serve.ts` is not needed — `python3 -m http.server` in `game/` works too).

- **Move** WASD / arrow keys, **swing your axe** with mouse click or Space, **E** gather, **Q** eat, **1–4** build, **P** pause, **M** mute.
- **By day:** gather wood from trees, stone from rocks, berries and fiber from bushes. Hunt rabbits for meat.
- **Before dark:** build a **campfire** (5 wood + 3 stone) — it lights the night, heals you nearby, and cooks meat you eat beside it. **Spike traps** wound wolves; **torches** widen your lantern light; **bandages** close wounds.
- **At night:** wolves hunt. They see farther in the dark and slow down near a lit fire. Away from fire you freeze and lose health. Hunger always drains — starve and your health follows.
- **Score:** days survived × 100, plus gathering, kills and building. How many days can you last?

## What's inside

- `game/index.html` — the page; `game/src/` is split by job: `config.js` (tuning + recipes), `random.js` (seeded RNG), `world.js` (island gen + day/night clock), `player.js` (axe, eating, building), `enemies.js` (wolf + rabbit AI), `render.js` (world, lighting, HUD), `audio.js` (synthesised WebAudio SFX), `shots.js` (deterministic screenshot scenes), `main.js` (boot + game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — 4 real renders of the game's own code: title, day, night, game over. Each is staged by `?shot=…&seed=1` (see `shots.json`), played forward by the real rules with an autopilot.

## License

MIT — see `LICENSE`.
