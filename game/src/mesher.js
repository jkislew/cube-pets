// Turns the block grid into flat vertex colours, one buffer per 16x16 chunk.
// Faces facing a solid neighbour are dropped, and each corner is darkened by
// the blocks around it (cheap ambient occlusion) so hillsides read clearly.
// The far backdrop islets pass through the same path as the main island.

import { WORLD, BY_ID } from './config.js';

const FACES = [
  {
    normal: [1, 0, 0],
    u: [0, 0, 1],
    v: [0, 1, 0],
    shade: 0.78,
    corners: [[-1, -1], [-1, 1], [1, 1], [1, -1]],
    kind: 'side',
  },
  {
    normal: [-1, 0, 0],
    u: [0, 0, 1],
    v: [0, 1, 0],
    shade: 0.90,
    corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    kind: 'side',
  },
  {
    normal: [0, 1, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    shade: 1.0,
    corners: [[-1, -1], [-1, 1], [1, 1], [1, -1]],
    kind: 'top',
  },
  {
    normal: [0, -1, 0],
    u: [1, 0, 0],
    v: [0, 0, 1],
    shade: 0.52,
    corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    kind: 'bottom',
  },
  {
    normal: [0, 0, 1],
    u: [1, 0, 0],
    v: [0, 1, 0],
    shade: 0.84,
    corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    kind: 'side',
  },
  {
    normal: [0, 0, -1],
    u: [1, 0, 0],
    v: [0, 1, 0],
    shade: 0.72,
    corners: [[-1, -1], [-1, 1], [1, 1], [1, -1]],
    kind: 'side',
  },
];

function grain(x, y, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// One chunk's vertices as [x,y,z,r,g,b,glow] for every triangle corner.
export function meshChunk(world, chunkX, chunkZ) {
  const out = [];
  const x0 = chunkX * WORLD.chunk;
  const z0 = chunkZ * WORLD.chunk;
  const x1 = Math.min(world.sx, x0 + WORLD.chunk);
  const z1 = Math.min(world.sz, z0 + WORLD.chunk);

  for (let x = x0; x < x1; x++) {
    for (let z = z0; z < z1; z++) {
      for (let y = 0; y < world.sy; y++) {
        const id = world.get(x, y, z);
        if (id === 0) continue;
        const block = BY_ID[id];
        if (!block) continue;
        const tint = 0.93 + grain(x, y, z) * 0.14;
        const coarse = 0.97 + grain(x >> 1, y >> 1, z >> 1) * 0.06;

        for (const face of FACES) {
          const nx = x + face.normal[0];
          const ny = y + face.normal[1];
          const nz = z + face.normal[2];
          if (world.isSolid(nx, ny, nz)) continue;

          let base;
          if (face.kind === 'top') base = block.topRgb;
          else if (face.kind === 'bottom') base = block.bottomRgb;
          else base = block.sideRgb;

          const quad = [];
          for (let corner = 0; corner < 4; corner++) {
            const [su, sv] = face.corners[corner];
            const ux = face.u[0] * su;
            const uy = face.u[1] * su;
            const uz = face.u[2] * su;
            const vx = face.v[0] * sv;
            const vy = face.v[1] * sv;
            const vz = face.v[2] * sv;

            const s1 = world.isSolid(nx + ux, ny + uy, nz + uz) ? 1 : 0;
            const s2 = world.isSolid(nx + vx, ny + vy, nz + vz) ? 1 : 0;
            const cc = world.isSolid(nx + ux + vx, ny + uy + vy, nz + uz + vz) ? 1 : 0;
            const open = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
            const ao = 0.66 + 0.115 * open;

            const vFrac = (sv + 1) / 2;
            let col = base;
            if (block.id === 1 && face.kind === 'side') {
              col = mix3(block.sideRgb, block.topRgb, Math.pow(vFrac, 2.2));
            }
            const boost = block.glow > 0 ? 1 + block.glow * 0.28 : 1;
            const light = face.shade * ao * tint * coarse * boost;

            const px = x + 0.5 + face.normal[0] * 0.5 + (ux + vx) * 0.5;
            const py = y + 0.5 + face.normal[1] * 0.5 + (uy + vy) * 0.5;
            const pz = z + 0.5 + face.normal[2] * 0.5 + (uz + vz) * 0.5;
            quad.push([
              px, py, pz,
              Math.min(1, col[0] * light),
              Math.min(1, col[1] * light),
              Math.min(1, col[2] * light),
              block.glow,
            ]);
          }
          for (const index of [0, 1, 2, 0, 2, 3]) {
            const v = quad[index];
            out.push(v[0], v[1], v[2], v[3], v[4], v[5], v[6]);
          }
        }
      }
    }
  }
  return new Float32Array(out);
}
