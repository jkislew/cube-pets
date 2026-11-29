[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/jkislew/cube-pets/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/jkislew/cube-pets/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

# Cube Pets

Cube Pets is a first-person voxel sandbox on a small floating island, and its one
rule is simple: **blocks are alive**. Break one and it does not vanish — it pops
up as a cube-shaped pet with eyes and a name, then follows you around in a
wobbly parade. Those pets are also your building material. Placing a block
spends a pet of that species, so every wall you raise makes your parade a little
smaller.

That trade is the heart of the game. At night a cold purple **Gloom** settles
over the island, and your warmth drains unless you are standing in the Hearth's
light. A big parade keeps you warm out in the dark, but offering pets to the
Hearth — the way to finish the game — spends exactly what protects you. You
choose, all night long, between progress and safety.

## How to play

- **Click** the page once to lock the mouse. **Mouse** looks, **W A S D** walks,
  **Space** jumps, **Shift** sprints.
- **Left click** mines the block under the crosshair, or pets a companion if one
  is under it. Every mined block becomes a new pet of that species.
- **Right click** places the selected species as a block, consuming one pet.
  Pick a species with **1–8** or the **mouse wheel**; the roster along the
  bottom shows what you have.
- **F** pets the nearest companion (hearts, a chirp, a little warmth).
- Bring pets to the glowing **Hearth** in the middle of the island and press
  **E** to offer one. Offer **24** and the island wakes up — that is the win.
- At night, watch the **Warmth** meter. Standing by the Hearth refills it;
  outside its ring, a large parade slows the drain. If warmth reaches zero, the
  Gloom takes you. Walk off the island and the void spits you back, colder.
- **M** mutes. **Esc** pauses. The ending screen has a restart that grows a
  brand new island.

## What is in the world

The island is generated from one seed: rolling sward hills, loam and slate
layers, dune beaches, pink bloom trees, glowing gleam spikes and blocky clouds
drifting overhead. The Hearth sits on a slate plateau with four lamp posts. All
eight species can be mined, carried as pets and placed again.

## Run it

```sh
node serve.ts
```

Open <http://localhost:8080>. There is no build step: the game is plain
`index.html`, CSS and ES modules under `game/`, with a hand-written WebGL
renderer and no libraries at all.

For the three screenshots, the page accepts `?shot=start`, `?shot=play` or
`?shot=end` (plus `&seed=<number>`), stages a scene and sets
`window.__shotReady` when it has rendered.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory and writes
`dossier.json` there with the vendored make.fun helper. Keep
`vendor/makefun-game.ts` untouched.
