[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jkislew/cube-pets/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jkislew/cube-pets/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Cube Pets

Cube Pets is a small first-person voxel sandbox on an island. You mine blocks, and the blocks
you mine do not disappear: each one shrinks and hops away as a little cube pet that trails after
you, so the more you dig, the longer your cheerful parade of blocks becomes.

Everything is plain HTML, CSS and JavaScript ES modules: no libraries, no network calls, no build
step. The world is a seeded voxel island, rendered with a hand-written WebGL renderer, and the whole
game is a handful of small modules under `game/src/`.

## How to play

- **Click the page** to lock the mouse.
- **Mouse** looks around, **W A S D** walks, **Space** jumps.
- **Left click** mines the block under the crosshair (up to six blocks away).
- Every mined block becomes a **cube pet** that lands, hops and follows you in a loose trailing
  line, grounded on the terrain under its own column.
- The badge in the corner keeps score: **Pets following: N**.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080>. The game lives in `game/` and is plain static files, so any
static server works too.

Screenshots can be staged deterministically with `?shot=start`, `?shot=play` or `?shot=end`, plus
`&seed=<number>` for a different island; the page sets `window.__shotReady` once a staged scene has
finished rendering.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory and writes `dossier.json`
there with the vendored make.fun helper.
