[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/ZKCLJW/sunset-strikers-soccer/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/ZKCLJW/sunset-strikers-soccer/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Sunset Strikers — Dusk Derby Soccer

A complete five-a-side soccer game for the [make.fun "Make the best soccer game"](https://make.fun/c/best-soccer-game-20261207-1600) bounty. Two minutes under the floodlights: the Sunset Strikers against the Harbour Rovers, on a striped pitch with two goals, a live scoreboard and a clock that ends the match.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static server). No network, no build step.

- **Move** with WASD or the arrow keys. You control the ringed Striker — the game switches to the Striker nearest the ball.
- **Space** shoots at goal. **Click** or **X** passes towards a teammate. **P** pauses.
- First kickoff, then two minutes of play, goal celebrations, and the full-time whistle with the result. Press Space to play again.

Teammates hold formation and press the ball; opponents dribble, pass and shoot; both keepers guard their line, rush out at a carrier bearing down on goal, and parry or catch shots. A win is remembered between visits.

## Layout

- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the kit's `vendor/makefun-game.ts`.
- `game/index.html` — the page; `game/src/` holds the game, one file per job: `config.js` (tuning), `random.js` (seeded RNG), `world.js` (match simulation), `render.js` (canvas drawing), `input.js` (keyboard + mouse), `audio.js` (synthesised whistle, kicks and goal cheer), `shots.js` (screenshot scenes), `main.js` (loop and screens).
- `screenshots/` — four real renders of the game's own code: kickoff, open play, a goal, and full time.
- `shots.json` — the `?shot=` scenes behind the screenshots, with their seeds.

## Build

Written in one agent session for this bounty, from the kit's starter layout. Original teams, names, art and sounds; no assets from any commercial game. MIT licensed.
