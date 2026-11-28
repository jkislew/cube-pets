// The world: one flat Uint8Array of voxel ids for the whole island, generated from a seed, read and
// written by block, plus the two queries the game leans on: the ground height under a point and the
// first block a ray from the camera hits.

import { BLOCK, ISLAND, WORLD } from './config.js';
import { fbm, mulberry32, smoothstep } from './random.js';

/** Index of a voxel in the flat array. No bounds check: callers go through inside(). */
const index = (x, y, z) => x + z * WORLD.size + y * WORLD.size * WORLD.size;

export class World {
  constructor(seed) {
    this.seed = seed;
    this.size = WORLD.size;
    this.depth = WORLD.depth;
    this.water = WORLD.water;
    this.voxels = new Uint8Array(this.size * this.size * this.depth);
    /** Bumped on every edit, so the renderer knows when to rebuild its mesh. */
    this.revision = 0;
    this.generate();
  }

  inside(x, y, z) {
    return x >= 0 && x < this.size && z >= 0 && z < this.size && y >= 0 && y < this.depth;
  }

  /** The block id at a voxel; anything outside the grid reads as air except below the floor. */
  get(x, y, z) {
    if (y < 0) return BLOCK.STONE;
    if (!this.inside(x, y, z)) return BLOCK.AIR;
    return this.voxels[index(x, y, z)];
  }

  /**
   * Whether a block solidly stops you. The vertical faces of the island count as walls (an invisible
   * shore you cannot wander off), so play stays on the island instead of in the endless ocean.
   */
  isSolid(x, y, z) {
    if (y < 0) return true;
    if (y >= this.depth) return false;
    if (x < 0 || x >= this.size || z < 0 || z >= this.size) return true;
    return this.voxels[index(x, y, z)] !== BLOCK.AIR;
  }

  /** Writes a block and marks the mesh stale; returns false when the voxel was already that value. */
  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return false;
    const at = index(x, y, z);
    if (this.voxels[at] === id) return false;
    this.voxels[at] = id;
    this.revision++;
    return true;
  }

  /** The y of the ground surface at a world position: the top of the highest solid block in its column. */
  surfaceAt(x, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (bx < 0 || bx >= this.size || bz < 0 || bz >= this.size) return this.water;
    for (let y = this.depth - 1; y >= 0; y--) {
      if (this.voxels[index(bx, y, bz)] !== BLOCK.AIR) return y + 1;
    }
    return 0;
  }

  /** The block id sitting on top of a column, or air when the column is empty. */
  topBlock(x, z) {
    const bx = Math.floor(x);
    const bz = Math.floor(z);
    if (bx < 0 || bx >= this.size || bz < 0 || bz >= this.size) return BLOCK.AIR;
    for (let y = this.depth - 1; y >= 0; y--) {
      const block = this.voxels[index(bx, y, bz)];
      if (block !== BLOCK.AIR) return block;
    }
    return BLOCK.AIR;
  }

  /**
   * Where the player starts: the highest dry, walkable column near the middle of the island. Trees,
   * water and the shore are skipped, so you never begin on top of a canopy or in the sea.
   */
  spawnPoint() {
    const c = Math.floor(this.size / 2);
    const walkable = (x, z) => {
      const top = this.surfaceAt(x + 0.5, z + 0.5);
      const block = this.topBlock(x + 0.5, z + 0.5);
      return top > this.water + 1 && (block === BLOCK.GRASS || block === BLOCK.SAND) ? top : -1;
    };
    let best = null;
    for (let ring = 0; ring <= 10 && best === null; ring++) {
      for (let dz = -ring; dz <= ring; dz++) {
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const x = c + dx;
          const z = c + dz;
          if (x < 2 || z < 2 || x >= this.size - 2 || z >= this.size - 2) continue;
          const top = walkable(x, z);
          if (top < 0) continue;
          if (best === null || top > best.y) best = { x: x + 0.5, z: z + 0.5, y: top };
        }
      }
    }
    return best ?? { x: c + 0.5, z: c + 0.5, y: this.surfaceAt(c + 0.5, c + 0.5) };
  }

  /**
   * The first solid block a ray meets, by voxel traversal (Amanatides and Woo), or null. Returns the
   * block's integer coordinates and its id. Air-only rays stop at maxDistance.
   */
  raycast(origin, direction, maxDistance = 6) {
    let x = Math.floor(origin[0]);
    let y = Math.floor(origin[1]);
    let z = Math.floor(origin[2]);
    const stepX = direction[0] > 0 ? 1 : -1;
    const stepY = direction[1] > 0 ? 1 : -1;
    const stepZ = direction[2] > 0 ? 1 : -1;
    const deltaX = direction[0] === 0 ? Infinity : Math.abs(1 / direction[0]);
    const deltaY = direction[1] === 0 ? Infinity : Math.abs(1 / direction[1]);
    const deltaZ = direction[2] === 0 ? Infinity : Math.abs(1 / direction[2]);
    // Ray distance to the first voxel boundary on each axis: the distance into the cell along that
    // axis divided by how fast the ray covers it.
    const boundary = (start, cell, component, step) => {
      if (component === 0) return Infinity;
      const into = step > 0 ? cell + 1 - start : start - cell;
      return into / Math.abs(component);
    };
    let maxX = boundary(origin[0], x, direction[0], stepX);
    let maxY = boundary(origin[1], y, direction[1], stepY);
    let maxZ = boundary(origin[2], z, direction[2], stepZ);
    let travelled = 0;
    for (let guard = 0; guard < 512; guard++) {
      const block = this.get(x, y, z);
      if (block !== BLOCK.AIR && y < this.depth) return { x, y, z, block };
      if (travelled > maxDistance) return null;
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        travelled = maxX;
        maxX += deltaX;
      } else if (maxY < maxZ) {
        y += stepY;
        travelled = maxY;
        maxY += deltaY;
      } else {
        z += stepZ;
        travelled = maxZ;
        maxZ += deltaZ;
      }
      if (!this.inside(x, y, z)) return null;
    }
    return null;
  }

  /** Fills the grid with a round island: grassy hills, sandy shore, stone underneath, a few trees. */
  generate() {
    const center = this.size / 2;
    const radius = this.size / 2;
    const rand = mulberry32(this.seed);
    const heights = new Uint8Array(this.size * this.size);

    // Pass one: a round island whose hills fade out to a beach and then to sea.
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const dx = (x + 0.5 - center) / radius;
        const dz = (z + 0.5 - center) / radius;
        const distance = Math.hypot(dx, dz);
        const land = 1 - smoothstep(ISLAND.shore, 1.0, distance);
        const noise = fbm(x * 0.085, z * 0.085, this.seed);
        const height = Math.round(this.water - 2 + land * (ISLAND.hill + ISLAND.roughness * noise + 1.8));
        heights[x + z * this.size] = Math.max(2, Math.min(this.depth - 4, height));
      }
    }

    // Pass two: one averaging pass, so the ground rolls instead of stepping into cliffs.
    const smoothed = new Uint8Array(heights);
    for (let z = 1; z < this.size - 1; z++) {
      for (let x = 1; x < this.size - 1; x++) {
        const at = x + z * this.size;
        const around = (heights[at - 1] + heights[at + 1] + heights[at - this.size] + heights[at + this.size]) / 4;
        smoothed[at] = Math.round(heights[at] * 0.45 + around * 0.55);
      }
    }
    this.columns = smoothed;

    // Pass three: fill each column with stone, dirt and a grass or sand cap.
    for (let z = 0; z < this.size; z++) {
      for (let x = 0; x < this.size; x++) {
        const h = smoothed[x + z * this.size];
        const sandy = h <= this.water + 1;
        for (let y = 0; y < h; y++) {
          let id = BLOCK.STONE;
          if (y === h - 1) id = sandy ? BLOCK.SAND : BLOCK.GRASS;
          else if (y >= h - 3) id = sandy ? BLOCK.SAND : BLOCK.DIRT;
          this.voxels[index(x, y, z)] = id;
        }
        // A little variation deep down, so the rock does not read as one flat wall.
        for (let y = 0; y < h - 4; y++) {
          if (rand() < 0.06) this.voxels[index(x, y, z)] = BLOCK.DIRT;
        }
      }
    }

    this.plantTrees(rand);
  }

  /** Scatters a few blocky trees on the dry, inland part of the island, well apart from each other. */
  plantTrees(rand) {
    const center = this.size / 2;
    const plantedAt = [];
    for (let attempt = 0; attempt < 400 && plantedAt.length < ISLAND.treeCount; attempt++) {
      const x = 5 + Math.floor(rand() * (this.size - 10));
      const z = 5 + Math.floor(rand() * (this.size - 10));
      const distance = Math.hypot(x + 0.5 - center, z + 0.5 - center) / (this.size / 2);
      if (distance > 0.58) continue;
      if (plantedAt.some((tree) => Math.hypot(tree.x - x, tree.z - z) < ISLAND.treeSpacing)) continue;
      const ground = this.surfaceAt(x + 0.5, z + 0.5);
      if (ground <= this.water + 2 || ground > this.depth - 9) continue;
      if (this.topBlock(x + 0.5, z + 0.5) !== BLOCK.GRASS) continue;
      // Do not grow a tree into the side of another one.
      let crowded = false;
      for (let dz = -2; dz <= 2 && !crowded; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (this.get(x + dx, ground + 2, z + dz) === BLOCK.LEAVES) {
            crowded = true;
            break;
          }
        }
      }
      if (crowded) continue;
      this.addTree(x, ground, z);
      plantedAt.push({ x, z });
    }
  }

  /** A trunk of 3 to 5 logs under a leafy crown. */
  addTree(x, ground, z) {
    const trunk = 3 + (Math.abs(x * 7 + z * 13) % 3);
    const top = ground + trunk;
    for (let y = ground; y < top; y++) this.voxels[index(x, y, z)] = BLOCK.LOG;
    for (let dy = -1; dy <= 2; dy++) {
      const spread = dy === 2 ? 1 : 2;
      for (let dz = -spread; dz <= spread; dz++) {
        for (let dx = -spread; dx <= spread; dx++) {
          if (Math.abs(dx) === spread && Math.abs(dz) === spread && dy === 2) continue;
          const at = index(x + dx, top + dy, z + dz);
          if (this.inside(x + dx, top + dy, z + dz) && this.voxels[at] === BLOCK.AIR) this.voxels[at] = BLOCK.LEAVES;
        }
      }
    }
  }
}
