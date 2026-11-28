// Mesh building: walks the voxel grid once and emits only the faces that can be seen, so a whole
// island is a single triangle soup the renderer uploads in one buffer. Also builds the water surface
// and the unit cube every pet is drawn with.

import { BLOCK, BLOCK_COLORS } from './config.js';
import { hash2 } from './random.js';

/** Terrain vertices are position (3), colour (3) and a baked shade (1). */
export const TERRAIN_STRIDE = 7;
/** Pet vertices are position (3) and a baked shade (1). */
export const CUBE_STRIDE = 4;

/**
 * The six faces of a unit cube: the neighbour offset each faces, the four corners in 0/1 offsets, and
 * the light that face catches. Cheerful and readable: tops bright, sides varied, bottoms dark.
 */
export const FACES = [
  { normal: [0, 1, 0], shade: 1.0, corners: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]] },
  { normal: [0, -1, 0], shade: 0.45, corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [1, 0, 0], shade: 0.82, corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
  { normal: [-1, 0, 0], shade: 0.66, corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
  { normal: [0, 0, 1], shade: 0.9, corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [0, 0, -1], shade: 0.74, corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
];

/**
 * Every visible face of the island as one interleaved array. A face is emitted when its neighbour is
 * air, and the bottom of the world is skipped because nothing can see it.
 */
export function buildTerrain(world) {
  const out = [];
  const size = world.size;
  const depth = world.depth;

  const emit = (x, y, z, face, r, g, b) => {
    const [a, c, d, e] = face.corners;
    const shade = face.shade;
    // Winding is irrelevant (culling is off), so two triangles per quad, six vertices.
    for (const corner of [a, c, d, a, d, e]) {
      out.push(x + corner[0], y + corner[1], z + corner[2], r, g, b, shade);
    }
  };

  for (let y = 0; y < depth; y++) {
    for (let z = 0; z < size; z++) {
      for (let x = 0; x < size; x++) {
        const block = world.get(x, y, z);
        if (block === BLOCK.AIR) continue;
        const base = BLOCK_COLORS[block] ?? [1, 0, 1];
        // A per-voxel brightness wobble, so a big grass field reads as blocks rather than a slab.
        const jitter = 0.92 + hash2(x * 3 + y * 7, z * 5 + y * 11, world.seed) * 0.14;
        const r = base[0] * jitter;
        const g = base[1] * jitter;
        const b = base[2] * jitter;
        for (const face of FACES) {
          if (y === 0 && face.normal[1] === -1) continue;
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          const neighbour = ny < 0 ? BLOCK.STONE : world.get(nx, ny, nz);
          if (neighbour !== BLOCK.AIR) continue;
          emit(x, y, z, face, r, g, b);
        }
      }
    }
  }
  return { vertices: new Float32Array(out), count: out.length / TERRAIN_STRIDE };
}

/** The sea: one quad per column whose ground sits below the water line, all at the same height. */
export function buildWater(world) {
  const out = [];
  const size = world.size;
  const level = world.water + 0.02;
  for (let z = 0; z < size; z++) {
    for (let x = 0; x < size; x++) {
      if (world.surfaceAt(x + 0.5, z + 0.5) >= world.water) continue;
      const ripple = 0.94 + hash2(x, z, world.seed ^ 0x51ed) * 0.12;
      for (const corner of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
        out.push(x + corner[0], level, z + corner[1], ripple);
      }
    }
  }
  return { vertices: new Float32Array(out), count: out.length / 4 };
}

/** The unit cube, base on y = 0, used for every pet: position (3) and shade (1) per vertex. */
export function cubeGeometry() {
  const out = [];
  for (const face of FACES) {
    const [a, c, d, e] = face.corners;
    for (const corner of [a, c, d, a, d, e]) {
      out.push(corner[0] - 0.5, corner[1], corner[2] - 0.5, face.shade);
    }
  }
  return { vertices: new Float32Array(out), count: out.length / CUBE_STRIDE };
}
