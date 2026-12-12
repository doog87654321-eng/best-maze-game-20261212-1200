[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/doog87654321-eng/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/doog87654321-eng/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

# Emberwick — The Sunken Garden Maze

Five hedge mazes sink a little deeper every dusk, and you are their lantern
keeper. Each garden is a fresh procedurally grown maze: gather every **sun
key**, dodge the **thorn sprites** that patrol and hunt through the hedges,
and slip through the **moon gate** before your lantern burns down.

![Emberwick gameplay](screenshots/1-gameplay.jpg)

## How to play

- **Walk** with WASD or the arrow keys, swipe on touch screens, or **click**
  any spot in the maze — or on the explored map — and the keeper strolls
  there along the shortest path.
- **Sun keys** unlock the moon gate. The gate is marked in the world and
  glows on your map, but it stays chained until every key is found.
- **Your map fills in as you explore.** The side panel shows the explored
  maze, found keys and gems, the gate, and you — plus lantern time, score,
  step count and map percentage, so every run is timed and counted.
- **Gems** are worth 50 points, sun keys 300, and clearing a garden pays a
  gate bonus plus bonuses for lantern time and hearts kept.
- **Thorn sprites** sting for one heart and knock you back. They wander
  while you are far and hunt when you are near — their eyes turn red.
- **H** asks the lantern for a hint path (−25 points), **P** pauses,
  **R** restarts the garden, **M** mutes the synthesised garden sounds.

The five gardens — Bramble Steps, Crystal Hollow, Mothlight Terraces,
Thornspire Court and The Moon Gate — grow larger, hold more keys and wake
more sprites as you descend. A seed decides every garden's shape; the title
screen can grow a brand-new set.

Everything is original and self-contained: the art is drawn with canvas
paths, the music and effects are synthesised with WebAudio, and the game
loads no network resources at all.

## Run it

Play in a desktop browser by serving the static game folder:

```sh
cd game
python3 -m http.server 8080
# then open http://localhost:8080
```

Or hand the entry in the make.fun way — `main.ts` (Node 22) copies `game/`
and `screenshots/` to the output directory and writes `dossier.json` with
the kit's `buildDossier`:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page shell (one 1280×720 canvas)
- `game/src/main.js` — game state, input, movement, sprites, scoring
- `game/src/maze.js` — maze generation, landmarks, BFS pathfinding
- `game/src/render.js` — the dusk garden, HUD, explored map, screens
- `game/src/audio.js` — WebAudio-synthesised music and effects
- `vendor/makefun-game.ts` — the make.fun kit library, copied unchanged
- `screenshots/` — real renders of the game, cover first
- `main.ts` — the deterministic hand-in program

MIT licensed; see `LICENSE`.
