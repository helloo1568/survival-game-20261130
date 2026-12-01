# Emberfall — survive the ashen wilds: 4 buildables, 6 resources, 3 pressures, 2 prey + wolf packs, daily quests

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/helloo1568/survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/helloo1568/survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A complete, original 2D survival game for make.fun's "Make the best survival game" bounty. It runs offline in a desktop browser from its own static files — no network requests, no libraries, no build step.

## Play

Open `game/index.html` in desktop Chrome (serve `game/` from any static server, e.g. `node serve.ts` is not needed — `python3 -m http.server` in `game/` works too).

- **Move** WASD / arrow keys, **swing your axe** with mouse click or Space, **E** gather, **Q** eat, **1–4** build, **P** pause, **M** mute.
- **By day:** gather wood from pines and trees, stone from rocks, berries and fiber from bushes. Hunt rabbits and deer for meat. Each day has a named quest on the big objective line — day 1 is building a campfire before dark. The **field journal** on the right never leaves the screen: a compass whose needle points home to your fire, your grid reference, the quest checklist, the workbench, and a log of what the wilds just did ("Deer spotted — 263 paces", "Wolf pack circling — 429 paces").
- **Before dark:** build a **campfire** (5 wood + 3 stone) — it lights the night, heals you nearby, and cooks meat you eat beside it. **Spike traps** wound wolves; **torches** widen your lantern light; **bandages** close wounds.
- **At night:** wolves hunt. They see farther in the dark and slow down near a lit fire. From night 2 the pack brings an **alpha wolf** — bigger, tougher, a harder bite. Away from fire you freeze and lose health. Hunger always drains — starve and your health follows.
- **Score:** live on the HUD as you play — days survived × 100, plus gathering, kills, wolves driven off and the alpha. How many days can you last?

## What's inside

- `game/index.html` — the page; `game/src/` is split by job: `config.js` (tuning + recipes + daily quests), `random.js` (seeded RNG), `world.js` (island gen + day/night clock), `player.js` (axe, eating, building, live score), `enemies.js` (wolf + alpha + rabbit + deer AI), `render.js` (world, lighting, HUD), `audio.js` (synthesised WebAudio SFX), `shots.js` (deterministic screenshot scenes), `main.js` (boot + game loop).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `screenshots/` — 4 real renders of the game's own code: title, day, night, game over. Each is staged by `?shot=…&seed=1` (see `shots.json`), played forward by the real rules with an autopilot.

## License

MIT — see `LICENSE`.
