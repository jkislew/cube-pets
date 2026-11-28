// Screenshot staging. ?shot=start|play|end builds a fixed, frame-frozen scene from the seed, so each
// render is repeatable and shows the game at its best rather than whatever the camera happened to
// catch. The viewpoint is chosen from the island itself: the spot with the longest clear line of
// sight, which lands you on open ground looking across the valley instead of into a tree.

import { BLOCK, PETS } from './config.js';

/** Colours the staged pets cycle through, as if those blocks had been mined. */
const MINE_ORDER = [BLOCK.GRASS, BLOCK.SAND, BLOCK.STONE, BLOCK.DIRT, BLOCK.LEAVES, BLOCK.GRASS];

/** The eight directions the staging considers, as unit vectors. */
const DIRS = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [0.7, 0.7],
  [0.7, -0.7],
  [-0.7, 0.7],
  [-0.7, -0.7],
];

/** How far (in blocks) the view from (x, z) stays clear along a direction, up to `limit`. */
function clearAhead(world, x, z, dirX, dirZ, limit) {
  const eye = world.surfaceAt(x, z) + 1.5;
  let clear = 0;
  for (let d = 1; d <= limit; d += 0.5) {
    const px = x + dirX * d;
    const pz = z + dirZ * d;
    if (world.surfaceAt(px, pz) > eye - 0.6) break;
    const bx = Math.floor(px);
    const bz = Math.floor(pz);
    if (world.isSolid(bx, Math.floor(eye), bz) || world.isSolid(bx, Math.floor(eye + 0.8), bz)) break;
    clear = d;
  }
  return clear;
}

/** Every column with a tree on it, so a staged camera can keep its distance from canopies. */
function treeColumns(world) {
  const trees = [];
  for (let z = 0; z < world.size; z++) {
    for (let x = 0; x < world.size; x++) {
      const block = world.topBlock(x + 0.5, z + 0.5);
      if (block === BLOCK.LOG || block === BLOCK.LEAVES) trees.push({ x, z });
    }
  }
  return trees;
}

/** How far (in blocks) the nearest tree stands from (x, z). */
function treeDistance(trees, x, z) {
  let nearest = Infinity;
  for (const tree of trees) nearest = Math.min(nearest, Math.hypot(tree.x + 0.5 - x, tree.z + 0.5 - z));
  return nearest;
}

/** The share of the ground within `radius` blocks of (x, z) that is dry land, 0..1. */
function dryAround(world, x, z, radius) {
  let dry = 0;
  let seen = 0;
  for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 8) {
    for (const r of [radius * 0.5, radius]) {
      seen++;
      if (world.surfaceAt(x + Math.cos(angle) * r, z + Math.sin(angle) * r) > world.water) dry++;
    }
  }
  return dry / seen;
}

/** The share of the next `limit` blocks along a direction that is dry land, 0..1. */
function landAhead(world, x, z, dirX, dirZ, limit) {
  let dry = 0;
  let seen = 0;
  for (let d = 2; d <= limit; d++) {
    seen++;
    if (world.surfaceAt(x + dirX * d, z + dirZ * d) > world.water) dry++;
  }
  return seen === 0 ? 0 : dry / seen;
}

/**
 * The best place to stand for a screenshot: a walkable, open column near the middle of the island
 * with a long unobstructed view over dry land, and the direction that view runs in.
 */
function viewpoint(world) {
  const center = Math.floor(world.size / 2);
  const trees = treeColumns(world);
  let best = null;
  for (let dz = -14; dz <= 14; dz++) {
    for (let dx = -14; dx <= 14; dx++) {
      const x = center + dx;
      const z = center + dz;
      if (x < 3 || z < 3 || x >= world.size - 3 || z >= world.size - 3) continue;
      const block = world.topBlock(x + 0.5, z + 0.5);
      if (block !== BLOCK.GRASS && block !== BLOCK.SAND) continue;
      // A canopy two steps away fills half the frame; keep the camera well clear of the trees.
      if (treeDistance(trees, x + 0.5, z + 0.5) < 8) continue;
      for (const [dirX, dirZ] of DIRS) {
        const clear = clearAhead(world, x + 0.5, z + 0.5, dirX, dirZ, 24);
        const land = landAhead(world, x + 0.5, z + 0.5, dirX, dirZ, 20);
        // Prefer standing inland, a little high, looking across the island rather than out to sea.
        const inland = dryAround(world, x + 0.5, z + 0.5, 7);
        const height = world.surfaceAt(x + 0.5, z + 0.5);
        // Looking slightly downhill keeps a line of pets on screen instead of behind a crest.
        const slope = height - world.surfaceAt(x + 0.5 + dirX * 9, z + 0.5 + dirZ * 9);
        const score = inland * 16 + land * 20 + Math.min(clear, 12) + height * 0.3 + slope * 1.4 - Math.hypot(dx, dz) * 0.1;
        if (best === null || score > best.score) best = { x: x + 0.5, z: z + 0.5, dirX, dirZ, clear, score };
      }
    }
  }
  return best ?? { x: center + 0.5, z: center + 0.5, dirX: 0, dirZ: 1, clear: 6, score: 0 };
}

/** Removes the top block of the columns within a small patch in front of the viewpoint. */
function carvePatch(world, view, from, to, lateral) {
  for (let d = from; d <= to; d++) {
    for (let side = -lateral; side <= lateral; side++) {
      const x = Math.floor(view.x + view.dirX * d - view.dirZ * side);
      const z = Math.floor(view.z + view.dirZ * d + view.dirX * side);
      const top = world.surfaceAt(x + 0.5, z + 0.5) - 1;
      if (world.topBlock(x + 0.5, z + 0.5) === BLOCK.GRASS || world.topBlock(x + 0.5, z + 0.5) === BLOCK.SAND) {
        world.set(x, top, z, BLOCK.AIR);
      }
    }
  }
}

/**
 * A loose line of pets down the sightline, each posed mid-hop so the squash and stretch shows in a
 * still frame. Returns how many were placed.
 */
function petsAlongView(pets, world, view, count, spacing, start = 3.2) {
  let placed = 0;
  for (let i = 0; i < count; i++) {
    const distance = start + i * spacing;
    if (distance > view.clear + 1.5) break;
    const wobble = Math.sin(i * 1.7) * 0.9;
    const x = view.x + view.dirX * distance - view.dirZ * wobble;
    const z = view.z + view.dirZ * distance + view.dirX * wobble;
    const top = world.topBlock(x, z);
    // Never pose a pet on a canopy: it would read as a cube floating in the sky.
    if (top === BLOCK.LOG || top === BLOCK.LEAVES) continue;
    const pet = pets.add(x, z, MINE_ORDER[i % MINE_ORDER.length], world);
    const phase = ((i * 3) % 5) / 5 + 0.18;
    pet.phase = phase;
    pet.moving = true;
    pet.y = world.surfaceAt(x, z) + Math.sin(phase * Math.PI) * PETS.hopHeight;
    pet.sx = 1 + Math.cos(phase * Math.PI * 2) * 0.22;
    pet.sy = 1 - Math.cos(phase * Math.PI * 2) * 0.26;
    placed++;
  }
  return placed;
}

/**
 * Builds one of the three staged scenes. Everything is deterministic: same seed, same shot.
 *   start  the cover: the island from an open rise, start card up, a handful of pets
 *   play   a freshly mined patch with the parade hopping away across the island
 *   end    a long parade of pets, further back and further down the valley
 */
export function stageShot(name, world, player, pets, hud) {
  const view = viewpoint(world);
  pets.clear();

  player.x = view.x;
  player.z = view.z;
  player.y = world.surfaceAt(view.x, view.z) + 0.01;
  player.vy = 0;
  player.grounded = true;
  player.yaw = Math.atan2(-view.dirX, -view.dirZ);

  // Staged cameras sit a little above head height, looking down the slope: a first-person still from
  // 1.6 m on voxel ground is mostly a wall of the block in front of you.
  const lift = (amount) => {
    player.y += amount;
  };

  if (name === 'start') {
    lift(1.6);
    player.pitch = -0.17;
    petsAlongView(pets, world, view, 6, 1.15, 3.6);
    hud.showCard(true);
    return;
  }

  if (name === 'end') {
    lift(3.2);
    player.pitch = -0.34;
    carvePatch(world, view, 3, 8, 2);
    petsAlongView(pets, world, view, 26, 0.6, 5);
    hud.showCard(false);
    return;
  }

  // play
  lift(1.9);
  player.pitch = -0.22;
  carvePatch(world, view, 5, 9, 2);
  carvePatch(world, view, 6, 7, 1);
  petsAlongView(pets, world, view, 16, 0.85, 4.8);
  hud.showCard(false);
}
