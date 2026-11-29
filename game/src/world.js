// The island: its seeded terrain, the hearth plateau and every block edit.
// Blocks live in one flat Uint8Array with worldY as the slowest axis, so a
// neighbour lookup is three multiplies and an array read.

import { WORLD, BY_ID } from './config.js';
import { makeRng, fbm2, noise2, between, choose } from './random.js';

export class World {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.sx = WORLD.sizeX;
    this.sy = WORLD.sizeY;
    this.sz = WORLD.sizeZ;
    this.blocks = new Uint8Array(this.sx * this.sy * this.sz);
    this.heights = new Int16Array(this.sx * this.sz).fill(-1);
    this.center = { x: this.sx / 2, z: this.sz / 2 };
    this.hearth = { x: this.sx / 2 + 0.5, y: 0, z: this.sz / 2 + 0.5, baseY: 0 };
    // Start on the south lip of the plaza: flat footing, the Hearth in view,
    // and a gentle slope down to the rest of the island behind you.
    this.spawn = { x: this.sx / 2 + 1.5, y: 0, z: this.sz / 2 + 4.2 };
    this.generate();
  }

  index(x, y, z) {
    return (y * this.sz + z) * this.sx + x;
  }

  inside(x, y, z) {
    return x >= 0 && y >= 0 && z >= 0 && x < this.sx && y < this.sy && z < this.sz;
  }

  get(x, y, z) {
    if (!this.inside(x, y, z)) return 0;
    return this.blocks[this.index(x, y, z)];
  }

  isSolid(x, y, z) {
    return this.get(x, y, z) !== 0;
  }

  set(x, y, z, id) {
    if (!this.inside(x, y, z)) return;
    this.blocks[this.index(x, y, z)] = id;
    const hz = z * this.sx + x;
    if (id !== 0) {
      if (y > this.heights[hz]) this.heights[hz] = y;
    } else if (y === this.heights[hz]) {
      let top = -1;
      for (let yy = y - 1; yy >= 0; yy--) {
        if (this.isSolid(x, yy, z)) { top = yy; break; }
      }
      this.heights[hz] = top;
    }
  }

  topAt(x, z) {
    if (x < 0 || z < 0 || x >= this.sx || z >= this.sz) return -1;
    return this.heights[z * this.sx + x];
  }

  // Highest floor a small body can stand on at this float position.
  floorAt(x, z) {
    const top = this.topAt(Math.floor(x), Math.floor(z));
    return top < 0 ? -Infinity : top + 1;
  }

  columnVisible(x, z) {
    return this.topAt(x, z) >= 0;
  }

  // ---------------------------------------------------------------- generation

  generate() {
    const rng = makeRng(this.seed ^ 0x51ed27);
    this.blocks.fill(0);
    this.heights.fill(-1);

    const cx = this.center.x;
    const cz = this.center.z;
    const coastSeed = this.seed + 1043;

    const edgeAt = (x, z) => {
      const angle = Math.atan2(z - cz, x - cx);
      const wobble = (noise2(Math.cos(angle) * 1.9 + 9, Math.sin(angle) * 1.9 + 9, coastSeed) - 0.5) * 8;
      const grain = (fbm2(x * 0.06, z * 0.06, this.seed + 311, 3) - 0.5) * 5;
      return 36.5 + wobble + grain;
    };

    for (let x = 0; x < this.sx; x++) {
      for (let z = 0; z < this.sz; z++) {
        const dist = Math.hypot(x - cx, z - cz);
        const edge = edgeAt(x, z);
        if (dist > edge) continue;
        const t = Math.max(0, Math.min(1, 1 - dist / edge));
        const hills = (fbm2(x * 0.05, z * 0.05, this.seed + 77, 4) - 0.5) * 11 * Math.min(1, t * 2.6);
        const ridge = (noise2(x * 0.13, z * 0.13, this.seed + 991) - 0.5) * 3.4 * t;
        let h = Math.round(13 + t * 5 + hills + ridge);
        h = Math.max(7, Math.min(this.sy - 8, h));
        const thick = 3 + Math.round(t * t * 19);
        const ragged = Math.round((noise2(x * 0.21, z * 0.21, this.seed + 55) - 0.5) * 4 * (1 - t));
        const bottom = Math.max(0, h - thick + ragged);
        const beach = t < 0.11;
        const surface = beach ? 4 : 1;
        const under = beach ? 4 : 2;
        for (let y = bottom; y <= h; y++) {
          let id;
          if (y === h) id = surface;
          else if (y > h - 3) id = under;
          else id = 3;
          this.blocks[this.index(x, y, z)] = id;
        }
        this.heights[z * this.sx + x] = h;
      }
    }

    this.growGrove(rng);
    this.sprinkleCrystals(rng);
    this.hangClouds(rng);
    this.buildHearth();
    this.floatIslets(rng);
    this.addDistantIslets(rng);
    this.carveSpawn();
  }

  growGrove(rng) {
    const cx = this.center.x;
    const cz = this.center.z;
    const tries = 90;
    let planted = 0;
    for (let i = 0; i < tries && planted < 30; i++) {
      const x = Math.floor(between(rng, 8, this.sx - 8));
      const z = Math.floor(between(rng, 8, this.sz - 8));
      if (Math.hypot(x - cx, z - cz) < 11) continue;
      const h = this.topAt(x, z);
      if (h < 10 || this.get(x, h, z) !== 1) continue;
      if (this.get(x, h + 1, z) !== 0) continue;
      const tall = 3 + Math.floor(rng() * 4);
      if (h + tall + 4 >= this.sy) continue;
      this.growTree(x, h, z, tall);
      planted++;
    }
    // a few low berry bushes
    for (let i = 0; i < 40; i++) {
      const x = Math.floor(between(rng, 6, this.sx - 6));
      const z = Math.floor(between(rng, 6, this.sz - 6));
      const h = this.topAt(x, z);
      if (h < 9 || this.get(x, h, z) !== 1) continue;
      if (Math.hypot(x - cx, z - cz) < 9) continue;
      this.set(x, h + 1, z, 5);
      if (rng() > 0.35) this.set(x, h + 2, z, 6);
    }
  }

  growTree(x, h, z, tall) {
    for (let i = 1; i <= tall; i++) this.set(x, h + i, z, 5);
    const crown = h + tall;
    for (let dy = -1; dy <= 2; dy++) {
      const radius = dy === 2 ? 1 : 2;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dz = -radius; dz <= radius; dz++) {
          const corners = Math.abs(dx) === radius && Math.abs(dz) === radius;
          if (corners && dy > 0) continue;
          if (dx * dx + dz * dz + dy * dy > radius * radius + 2) continue;
          const yy = crown + dy;
          if (this.get(x + dx, yy, z + dz) === 0) this.set(x + dx, yy, z + dz, 6);
        }
      }
    }
  }

  sprinkleCrystals(rng) {
    for (let i = 0; i < 9; i++) {
      const x = Math.floor(between(rng, 10, this.sx - 10));
      const z = Math.floor(between(rng, 10, this.sz - 10));
      const h = this.topAt(x, z);
      if (h < 8) continue;
      if (Math.hypot(x - this.center.x, z - this.center.z) < 10) continue;
      const spike = 1 + Math.floor(rng() * 3);
      for (let k = 1; k <= spike; k++) this.set(x, h + k, z, 7);
      if (spike > 1) {
        this.set(x + 1, h + 1, z, 7);
        this.set(x - 1, h + 1, z, 7);
      }
    }
  }

  hangClouds(rng) {
    for (let i = 0; i < 9; i++) {
      const cx = Math.floor(between(rng, 14, this.sx - 14));
      const cz = Math.floor(between(rng, 14, this.sz - 14));
      const y = Math.floor(between(rng, 32, this.sy - 4));
      const w = 3 + Math.floor(rng() * 5);
      const d = 2 + Math.floor(rng() * 4);
      for (let dx = -w; dx <= w; dx++) {
        for (let dz = -d; dz <= d; dz++) {
          const oval = (dx * dx) / (w * w) + (dz * dz) / (d * d);
          if (oval > 1) continue;
          if (rng() < 0.22) continue;
          const yy = y + (rng() < 0.3 ? 1 : 0);
          if (this.get(cx + dx, yy, cz + dz) === 0) this.set(cx + dx, yy, cz + dz, 8);
        }
      }
    }
  }

  buildHearth() {
    const cx = Math.floor(this.center.x);
    const cz = Math.floor(this.center.z);
    let plateau = 0;
    for (let dx = -6; dx <= 6; dx++) {
      for (let dz = -6; dz <= 6; dz++) {
        const h = this.topAt(cx + dx, cz + dz);
        if (h > plateau) plateau = h;
      }
    }
    for (let dx = -5; dx <= 5; dx++) {
      for (let dz = -5; dz <= 5; dz++) {
        if (dx * dx + dz * dz > 27) continue;
        const x = cx + dx;
        const z = cz + dz;
        for (let y = plateau + 1; y < plateau + 10 && y < this.sy; y++) {
          this.set(x, y, z, 0);
        }
        for (let y = plateau - 2; y <= plateau; y++) this.set(x, y, z, 3);
      }
    }
    // the plinth
    this.set(cx, plateau + 1, cz, 9);
    this.set(cx, plateau + 2, cz, 9);
    // four lamp posts and a ring of slate steps
    const posts = [[-3, -3], [3, -3], [-3, 3], [3, 3]];
    for (const [dx, dz] of posts) {
      for (let y = 1; y <= 2; y++) this.set(cx + dx, plateau + y, cz + dz, 9);
      this.set(cx + dx, plateau + 3, cz + dz, 7);
    }
    this.hearth = {
      x: cx + 0.5,
      y: plateau + 3.7,
      z: cz + 0.5,
      baseY: plateau,
    };
    this.plateau = plateau;
  }

  // A few small islets adrift beyond the coast. They are scenery only: too far
  // to reach, too high to climb, and nothing on them ever joins the game.
  floatIslets(rng) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + 0.7 + rng() * 0.5;
      const radius = 44 + rng() * 4;
      const w = 2 + Math.floor(rng() * 3);
      const d = 2 + Math.floor(rng() * 3);
      const cx = Math.round(this.center.x + Math.cos(angle) * radius);
      const cz = Math.round(this.center.z + Math.sin(angle) * radius);
      if (cx - w - 1 < 1 || cz - d - 1 < 1) continue;
      if (cx + w + 1 > this.sx - 2 || cz + d + 1 > this.sz - 2) continue;
      const top = 20 + Math.floor(rng() * 9);
      const slab = 2 + Math.floor(rng() * 2);
      for (let dx = -w; dx <= w; dx++) {
        for (let dz = -d; dz <= d; dz++) {
          const oval = (dx * dx) / (w * w + 0.001) + (dz * dz) / (d * d + 0.001);
          if (oval > 1.05) continue;
          const lip = oval > 0.62 ? 1 : 0;
          const y = top - lip;
          const depth = Math.max(1, slab - lip);
          for (let k = 0; k < depth; k++) {
            const id = k === 0 ? (rng() < 0.55 ? 1 : 4) : k === depth - 1 ? 3 : 2;
            this.set(cx + dx, y - k, cz + dz, id);
          }
          if (rng() < 0.12) this.set(cx + dx, y + 1, cz + dz, 7);
        }
      }
    }
  }

  // Three larger islets further out than the little drifting ones: a slate
  // keel, a loam band and a sward cap, each a different size and height so the
  // far skyline stays varied. Scenery only — nothing here is reachable.
  addDistantIslets(rng) {
    const specs = [
      { angle: 0.62, radius: 44, w: 4, d: 3, top: 21 },
      { angle: 2.62, radius: 45, w: 3, d: 4, top: 33 },
      { angle: 4.70, radius: 43, w: 4, d: 3, top: 27 },
    ];
    for (const spec of specs) {
      const cx = Math.round(this.center.x + Math.cos(spec.angle) * spec.radius);
      const cz = Math.round(this.center.z + Math.sin(spec.angle) * spec.radius);
      if (cx - spec.w < 1 || cz - spec.d < 1) continue;
      if (cx + spec.w > this.sx - 2 || cz + spec.d > this.sz - 2) continue;
      const top = spec.top + Math.floor(rng() * 4);
      const depth = 2 + Math.floor(rng() * 2);
      for (let dx = -spec.w; dx <= spec.w; dx++) {
        for (let dz = -spec.d; dz <= spec.d; dz++) {
          const oval = (dx * dx) / (spec.w * spec.w + 0.001) + (dz * dz) / (spec.d * spec.d + 0.001);
          if (oval > 1.02) continue;
          const x = cx + dx;
          const z = cz + dz;
          this.set(x, top, z, 1);
          if (depth === 2) {
            this.set(x, top - 1, z, 3);
          } else {
            this.set(x, top - 1, z, 2);
            this.set(x, top - 2, z, 3);
          }
        }
      }
    }
  }

  carveSpawn() {
    const h = this.topAt(Math.floor(this.spawn.x), Math.floor(this.spawn.z));
    this.spawn.y = (h < 0 ? this.plateau + 2 : h + 1) + 0.01;
  }

  // ---------------------------------------------------------------- queries

  // A block ray for mining and placing: walks the voxel grid cell by cell.
  raycast(origin, direction, maxDistance) {
    let x = Math.floor(origin[0]);
    let y = Math.floor(origin[1]);
    let z = Math.floor(origin[2]);
    const stepX = direction[0] > 0 ? 1 : -1;
    const stepY = direction[1] > 0 ? 1 : -1;
    const stepZ = direction[2] > 0 ? 1 : -1;
    const deltaX = direction[0] === 0 ? Infinity : Math.abs(1 / direction[0]);
    const deltaY = direction[1] === 0 ? Infinity : Math.abs(1 / direction[1]);
    const deltaZ = direction[2] === 0 ? Infinity : Math.abs(1 / direction[2]);
    let maxX = direction[0] === 0 ? Infinity : (stepX > 0 ? x + 1 - origin[0] : origin[0] - x) * deltaX;
    let maxY = direction[1] === 0 ? Infinity : (stepY > 0 ? y + 1 - origin[1] : origin[1] - y) * deltaY;
    let maxZ = direction[2] === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin[2] : origin[2] - z) * deltaZ;
    let normal = [0, 0, 0];
    let travelled = 0;
    for (let i = 0; i < 256 && travelled <= maxDistance; i++) {
      const id = this.get(x, y, z);
      if (id !== 0) return { x, y, z, id, normal, distance: travelled };
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        travelled = maxX;
        maxX += deltaX;
        normal = [-stepX, 0, 0];
      } else if (maxY < maxZ) {
        y += stepY;
        travelled = maxY;
        maxY += deltaY;
        normal = [0, -stepY, 0];
      } else {
        z += stepZ;
        travelled = maxZ;
        maxZ += deltaZ;
        normal = [0, 0, -stepZ];
      }
    }
    return null;
  }
}

export function blockInfo(id) {
  return BY_ID[id] ?? BY_ID[0];
}
