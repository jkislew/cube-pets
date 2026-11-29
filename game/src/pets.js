// The pets: every block you break hops away as a small cube with a face, trails
// after you and keeps you warm at night. This module owns their movement and
// their geometry; the game owns when they are born and offered.
//
// One in twelve Sparklings is GOLDEN: warm gold, a soft glow, worth three
// offerings at the Hearth and far warmer in a parade.

import { BY_ID, SPECIES, GOLDEN } from './config.js';
import { makeRng } from './random.js';

const MAX_PETS = 64;

const FACE_SHADE = [0.88, 0.80, 1.0, 0.56, 0.92, 0.72];

// Six faces of a local box, each four corners in counter-clockwise order.
const BOX_FACES = [
  { sign: [1, 0, 0], corners: [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]] },
  { sign: [-1, 0, 0], corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { sign: [0, 1, 0], corners: [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]] },
  { sign: [0, -1, 0], corners: [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]] },
  { sign: [0, 0, 1], corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { sign: [0, 0, -1], corners: [[-1, -1, -1], [-1, 1, -1], [1, 1, -1], [1, -1, -1]] },
];

// A yaw-rotated box, appended to a flat [x,y,z,r,g,b,glow] vertex list.
export function pushBox(out, cx, cy, cz, hx, hy, hz, yaw, color, glow = 0, light = 1) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  for (let f = 0; f < 6; f++) {
    const face = BOX_FACES[f];
    const shade = FACE_SHADE[f] * light;
    const r = Math.min(1, color[0] * shade);
    const g = Math.min(1, color[1] * shade);
    const b = Math.min(1, color[2] * shade);
    const verts = [];
    for (const corner of face.corners) {
      const lx = corner[0] * hx;
      const ly = corner[1] * hy;
      const lz = corner[2] * hz;
      verts.push([
        cx + lx * c + lz * s,
        cy + ly,
        cz - lx * s + lz * c,
        r, g, b, glow,
      ]);
    }
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const v = verts[index];
      out.push(v[0], v[1], v[2], v[3], v[4], v[5], v[6]);
    }
  }
}

function pushLocalBox(out, pet, yaw, ox, oy, oz, hx, hy, hz, color, glow = 0, light = 1) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  pushBox(
    out,
    pet.x + ox * c + oz * s,
    pet.y + oy,
    pet.z - ox * s + oz * c,
    hx, hy, hz, yaw, color, glow, light,
  );
}

const C = {
  eye: [0.98, 0.97, 1.0],
  pupil: [0.15, 0.13, 0.2],
  blush: [1.0, 0.52, 0.62],
  stem: [0.42, 0.78, 0.46],
  spark: [0.75, 1.0, 0.93],
  horn: [0.55, 0.58, 0.68],
};

export class PetManager {
  constructor(world, seed = 1) {
    this.world = world;
    this.pets = [];
    this.rng = makeRng(seed * 977 + 13);
    this.time = 0;
    this.heading = [0, 0, -1];
    this.serial = 0;
    this.lastJoin = null;
    this.frozen = false;
  }

  setWorld(world) {
    this.world = world;
    this.pets = [];
  }

  // Pass { golden: true } to force the rare variant, { golden: false } to keep
  // a Sparkling ordinary (the staged scenes do this), or nothing at all to roll
  // the 1-in-12 chance the way mining does.
  add(kind, x, y, z, options = {}) {
    const block = BY_ID[kind];
    if (!block || !block.pet) return null;
    const golden = kind === GOLDEN.kind
      ? (options.golden ?? this.rng() < GOLDEN.chance)
      : false;
    const size = 0.86 + this.rng() * 0.24;
    const pet = {
      kind,
      golden,
      x,
      y,
      z,
      yaw: this.rng() * Math.PI * 2,
      size,
      phase: this.rng() * 10,
      hopPhase: 0,
      hopEnergy: 0,
      blink: 0,
      blinkWait: 1 + this.rng() * 5,
      happy: 0,
      think: 0,
      wander: [0, 0],
      heading: [0, 0],
      idle: 0,
      zTimer: 1.5 + this.rng() * 3,
      serial: this.serial++,
    };
    this.pets.push(pet);
    if (this.pets.length > MAX_PETS) this.pets.shift();
    this.lastJoin = pet;
    return pet;
  }

  counts() {
    const counts = new Array(SPECIES.length).fill(0);
    for (const pet of this.pets) {
      const index = SPECIES.findIndex((b) => b.id === pet.kind);
      if (index >= 0) counts[index]++;
    }
    return counts;
  }

  total() {
    return this.pets.length;
  }

  goldenCount() {
    let count = 0;
    for (const pet of this.pets) if (pet.golden) count++;
    return count;
  }

  // How heavily the parade keeps you warm: a golden Sparkling is worth more
  // than its single body.
  paradeWarmth() {
    return this.pets.length + this.goldenCount() * (GOLDEN.warmth - 1);
  }

  nearest(origin, maxDistance = 4) {
    let best = null;
    let bestDist = maxDistance;
    for (const pet of this.pets) {
      const d = Math.hypot(pet.x - origin[0], pet.y - origin[1], pet.z - origin[2]);
      if (d < bestDist) {
        best = pet;
        bestDist = d;
      }
    }
    return best;
  }

  findIndex(pet) {
    return this.pets.indexOf(pet);
  }

  remove(pet) {
    const i = this.pets.indexOf(pet);
    if (i >= 0) this.pets.splice(i, 1);
    return pet;
  }

  clear() {
    this.pets = [];
  }

  update(dt, player) {
    this.time += dt;
    if (this.frozen) return;
    const world = this.world;
    const px = player.pos[0];
    const pz = player.pos[2];
    const speed2 = Math.hypot(player.vel[0], player.vel[2]);
    this.heading[0] *= 0.9;
    this.heading[2] *= 0.9;
    if (speed2 > 0.6) {
      this.heading[0] += (player.vel[0] / speed2) * 0.1;
      this.heading[2] += (player.vel[2] / speed2) * 0.1;
      const len = Math.hypot(this.heading[0], this.heading[2]);
      if (len > 0.001) {
        this.heading[0] /= len;
        this.heading[2] /= len;
      }
    }
    if (Math.hypot(this.heading[0], this.heading[2]) < 0.1) {
      this.heading = [-Math.sin(player.yaw), 0, -Math.cos(player.yaw)];
    }
    const hx = this.heading[0];
    const hz = this.heading[2];
    const sideX = -hz;
    const sideZ = hx;

    for (let i = 0; i < this.pets.length; i++) {
      const pet = this.pets[i];
      const lag = 1.7 + Math.min(i, 26) * 0.68;
      const sway = Math.sin(this.time * 0.9 + i * 1.7) * 0.75;
      let tx = px - hx * lag + sideX * sway;
      let tz = pz - hz * lag + sideZ * sway;

      pet.think -= dt;
      if (pet.think <= 0) {
        pet.think = 1.8 + this.rng() * 3.2;
        pet.wander = [(this.rng() - 0.5) * 2.4, (this.rng() - 0.5) * 2.4];
      }
      tx += pet.wander[0];
      tz += pet.wander[1];

      if (Math.hypot(tx - px, tz - pz) > 24) {
        tx = px + (tx - px) * 0.3;
        tz = pz + (tz - pz) * 0.3;
      }

      let floor = world.floorAt(tx, tz);
      if (!Number.isFinite(floor)) {
        tx = (tx + px) / 2;
        tz = (tz + pz) / 2;
        floor = world.floorAt(tx, tz);
        if (!Number.isFinite(floor)) floor = pet.y - 0.35;
      }

      const dx = tx - pet.x;
      const dz = tz - pet.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.4) {
        const speed = Math.min(9.5, 2.4 + dist * 2.1);
        const step = Math.min(dist, speed * dt);
        pet.x += (dx / dist) * step;
        pet.z += (dz / dist) * step;
        pet.heading = [dx / dist, dz / dist];
        pet.yaw = Math.atan2(dx, dz);
        pet.hopPhase += dt * (9 + speed * 0.9);
        pet.hopEnergy = Math.min(1, (dist - 0.4) * 0.8);
        pet.idle = 0;
      } else {
        pet.hopEnergy *= Math.max(0, 1 - dt * 5);
        pet.hopPhase += dt * 1.5;
        pet.idle += dt;
      }

      const ground = world.floorAt(pet.x, pet.z);
      let targetY = Number.isFinite(ground) ? ground + 0.36 * pet.size : pet.y;
      if (Math.abs(targetY - pet.y) > 4.5) targetY = pet.y;
      pet.y += (targetY - pet.y) * Math.min(1, dt * 11);

      pet.phase += dt;
      pet.zTimer -= dt;
      pet.blinkWait -= dt;
      if (pet.blinkWait <= 0) {
        pet.blink = 0.13;
        pet.blinkWait = 2 + this.rng() * 5;
      }
      if (pet.blink > 0) pet.blink -= dt;
      if (pet.happy > 0) {
        pet.happy -= dt;
        pet.hopEnergy = 1;
        pet.hopPhase += dt * 14;
        pet.yaw += dt * 4;
        pet.idle = 0;
        pet.zTimer = Math.max(pet.zTimer, 2.5);
      }
    }
  }

  buildGeometry() {
    const out = [];
    const time = this.time;
    for (const pet of this.pets) {
      const block = BY_ID[pet.kind];
      if (!block) continue;
      const s = pet.size;
      const hop = pet.hopEnergy > 0.02 ? Math.abs(Math.sin(pet.hopPhase)) * 0.34 * pet.hopEnergy : 0;
      const bob = Math.sin(time * 2.2 + pet.phase) * 0.035;
      const y = pet.y + hop + bob;
      let yaw = pet.yaw;
      if (pet.happy > 0) yaw += Math.sin(time * 22) * 0.35;

      const golden = pet.golden === true;
      const color = golden ? GOLDEN.body : block.petRgb;
      const glow = golden ? GOLDEN.glow : block.glow * 0.85;
      const bodyY = y;

      // body, slightly squashed while airborne
      const squash = 1 + hop * 0.1;
      pushBox(out, pet.x, bodyY, pet.z, 0.33 * s, 0.3 * s / squash, 0.33 * s, yaw, color, glow);

      // two little feet
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.15 * s, -0.32 * s, 0.02, 0.1 * s, 0.055 * s, 0.13 * s, [
        color[0] * 0.8, color[1] * 0.8, color[2] * 0.8,
      ]);
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.15 * s, -0.32 * s, 0.02, 0.1 * s, 0.055 * s, 0.13 * s, [
        color[0] * 0.8, color[1] * 0.8, color[2] * 0.8,
      ]);

      // face on the front
      const eyeH = (pet.blink > 0 ? 0.035 : 0.085) * s;
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.14 * s, 0.07 * s, 0.33 * s, 0.075 * s, eyeH, 0.015 * s, C.eye, 0, 1.05);
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.14 * s, 0.07 * s, 0.33 * s, 0.075 * s, eyeH, 0.015 * s, C.eye, 0, 1.05);
      if (pet.blink <= 0) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.14 * s, 0.05 * s, 0.35 * s, 0.036 * s, 0.045 * s, 0.008 * s, C.pupil, 0, 1);
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.14 * s, 0.05 * s, 0.35 * s, 0.036 * s, 0.045 * s, 0.008 * s, C.pupil, 0, 1);
      }
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.25 * s, -0.04 * s, 0.34 * s, 0.05 * s, 0.03 * s, 0.008 * s, C.blush, 0, 1.1);
      pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.25 * s, -0.04 * s, 0.34 * s, 0.05 * s, 0.03 * s, 0.008 * s, C.blush, 0, 1.1);

      // species flourishes
      if (pet.kind === 6) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0, 0.36 * s, 0, 0.025 * s, 0.09 * s, 0.025 * s, C.stem, 0, 1);
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.08 * s, 0.47 * s, 0, 0.09 * s, 0.045 * s, 0.05 * s, [1.0, 0.72, 0.82], 0.12);
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.08 * s, 0.47 * s, 0, 0.09 * s, 0.045 * s, 0.05 * s, [1.0, 0.72, 0.82], 0.12);
      } else if (pet.kind === 7) {
        const orbit = time * 2.6 + pet.phase;
        const spark = golden ? GOLDEN.trim : C.spark;
        pushLocalBox(
          out,
          { x: pet.x, y: bodyY, z: pet.z },
          yaw,
          Math.cos(orbit) * 0.55 * s,
          0.42 * s + Math.sin(orbit * 1.7) * 0.1,
          Math.sin(orbit) * 0.55 * s,
          0.04 * s, 0.04 * s, 0.04 * s, spark, 1,
        );
        pushLocalBox(
          out,
          { x: pet.x, y: bodyY, z: pet.z },
          yaw,
          Math.cos(orbit + 2.4) * 0.5 * s,
          0.25 * s,
          Math.sin(orbit + 2.4) * 0.5 * s,
          0.035 * s, 0.035 * s, 0.035 * s, spark, 1,
        );
        if (golden) {
          // a small crown, so gold reads even at a distance
          pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0, 0.43 * s, 0, 0.11 * s, 0.028 * s, 0.11 * s, GOLDEN.trim, 1, 1.1);
        }
      } else if (pet.kind === 3) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0, 0.38 * s, 0.06 * s, 0.055 * s, 0.11 * s, 0.055 * s, C.horn, 0, 1);
      } else if (pet.kind === 8) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, -0.42 * s, 0.04, 0, 0.075 * s, 0.14 * s, 0.19 * s, color, 0.4, 1.03);
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.42 * s, 0.04, 0, 0.075 * s, 0.14 * s, 0.19 * s, color, 0.4, 1.03);
      } else if (pet.kind === 5) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0, 0.02, -0.4 * s, 0.1 * s, 0.1 * s, 0.08 * s, [color[0] * 0.85, color[1] * 0.85, color[2] * 0.85], 0, 1);
      } else if (pet.kind === 1) {
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.06, 0.4 * s, -0.02, 0.02, 0.09 * s, 0.02, C.stem, 0, 1.1);
        pushLocalBox(out, { x: pet.x, y: bodyY, z: pet.z }, yaw, 0.12, 0.48 * s, -0.02, 0.06, 0.02, 0.03, [0.62, 0.88, 0.5], 0, 1.1);
      }
    }
    return new Float32Array(out);
  }
}

export { MAX_PETS };
