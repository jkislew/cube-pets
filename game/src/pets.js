// The pets. Every mined block becomes one: a small cube that takes the block's colour and follows the
// player down a trail of breadcrumbs, each pet a little further back than the last. They are always
// grounded on their own column's terrain, they hop with a squash and a stretch, and they are never
// solid, so the player can never be blocked by them.

import { PETS, PET_LIFT, BLOCK_COLORS } from './config.js';

export class PetFlock {
  constructor() {
    /** Nearest the player first; a new pet is added at the front and pushes the others back a slot. */
    this.pets = [];
    /** Breadcrumbs, oldest first, recording where the player has walked. */
    this.trail = [];
  }

  get length() {
    return this.pets.length;
  }

  /** The colour a pet takes from a mined block. */
  static colorFor(blockId) {
    const base = BLOCK_COLORS[blockId] ?? [0.9, 0.9, 0.9];
    return base.map((c) => Math.min(1, c * PET_LIFT));
  }

  /** Adds a pet at a mined block's centre. Returns the pet so a caller can pose it. */
  add(x, z, blockId, world) {
    const pet = {
      x,
      z,
      y: world.surfaceAt(x, z),
      phase: 0,
      moving: false,
      sx: 1,
      sy: 1,
      size: PETS.size,
      color: PetFlock.colorFor(blockId),
    };
    this.pets.unshift(pet);
    if (this.pets.length > PETS.max) this.pets.pop();
    return pet;
  }

  /** Forgets every pet and the trail (a restart, or a fresh staged scene). */
  clear() {
    this.pets.length = 0;
    this.trail.length = 0;
  }

  /**
   * Seeds the breadcrumb trail from a list of points, newest last. Used by the staged screenshots,
   * where nobody actually walks.
   */
  seedTrail(points) {
    this.trail = points.map((p) => ({ x: p.x, z: p.z }));
  }

  /** Records the player's position once it has moved far enough to matter. */
  recordTrail(player) {
    const last = this.trail[this.trail.length - 1];
    if (last === undefined) {
      this.trail.push({ x: player.x, z: player.z });
    } else if (Math.hypot(player.x - last.x, player.z - last.z) >= PETS.trailStep) {
      this.trail.push({ x: player.x, z: player.z });
      if (this.trail.length > PETS.trailMax) this.trail.shift();
    }
  }

  /** The trail point `distance` metres behind the player, or null before the trail exists. */
  trailPointAt(distance) {
    const trail = this.trail;
    if (trail.length === 0) return null;
    let left = distance;
    let ahead = trail[trail.length - 1];
    for (let i = trail.length - 2; i >= 0; i--) {
      const point = trail[i];
      const segment = Math.hypot(ahead.x - point.x, ahead.z - point.z);
      if (segment >= left) {
        const k = segment === 0 ? 0 : left / segment;
        return { x: ahead.x + (point.x - ahead.x) * k, z: ahead.z + (point.z - ahead.z) * k };
      }
      left -= segment;
      ahead = point;
    }
    return { x: trail[0].x, z: trail[0].z };
  }

  /** One animation and follow step. */
  update(dt, player, world) {
    this.recordTrail(player);
    for (let i = 0; i < this.pets.length; i++) {
      const pet = this.pets[i];
      const target = this.trailPointAt(PETS.spacing * (i + 1)) ?? { x: player.x, z: player.z };
      const dx = target.x - pet.x;
      const dz = target.z - pet.z;
      const distance = Math.hypot(dx, dz);

      if (distance > PETS.followDistance) {
        const step = Math.min(distance, PETS.speed * dt);
        pet.x += (dx / distance) * step;
        pet.z += (dz / distance) * step;
        pet.moving = true;
        pet.phase = (pet.phase + dt / PETS.hopSeconds) % 1;
      } else {
        pet.moving = false;
        pet.phase = 0;
      }

      // Grounded on the terrain of its own column, plus a hop arc only while hopping.
      const ground = world.surfaceAt(pet.x, pet.z);
      const hop = pet.moving ? Math.sin(pet.phase * Math.PI) * PETS.hopHeight : 0;
      pet.y = ground + hop;

      // Squashed wide on take-off and landing, tall and thin through the top of the hop.
      const wantedX = pet.moving ? 1 + Math.cos(pet.phase * Math.PI * 2) * 0.22 : 1;
      const wantedY = pet.moving ? 1 - Math.cos(pet.phase * Math.PI * 2) * 0.26 : 1;
      const ease = Math.min(1, dt * 14);
      pet.sx += (wantedX - pet.sx) * ease;
      pet.sy += (wantedY - pet.sy) * ease;
    }
  }
}
