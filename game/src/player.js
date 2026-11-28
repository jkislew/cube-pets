// The player: a box that walks, jumps and swims inside the voxel island. Mouse look lives in
// input.js; this file owns position, gravity and the collision sweep that keeps you out of blocks.

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    const spawn = world.spawnPoint();
    this.world = world;
    this.x = spawn.x;
    this.y = spawn.y + 0.01;
    this.z = spawn.z;
    this.vy = 0;
    this.yaw = 0;
    this.pitch = -0.12;
    this.grounded = true;
    this.inWater = false;
  }

  /** The eye position the camera sits at. */
  eyePosition() {
    return [this.x, this.y + PLAYER.eye, this.z];
  }

  /** The unit vector the camera looks along. */
  forward() {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  /** Whether the box at (x, y, z) overlaps any solid block. */
  touches(x, y, z) {
    const r = PLAYER.radius;
    const x0 = Math.floor(x - r);
    const x1 = Math.floor(x + r);
    const y0 = Math.floor(y + 0.0001);
    const y1 = Math.floor(y + PLAYER.height - 0.0001);
    const z0 = Math.floor(z - r);
    const z1 = Math.floor(z + r);
    for (let by = y0; by <= y1; by++) {
      for (let bz = z0; bz <= z1; bz++) {
        for (let bx = x0; bx <= x1; bx++) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  /** Water is not a block: it is the depth band between the seabed and the sea surface. */
  checkWater() {
    const floor = this.world.surfaceAt(this.x, this.z);
    this.inWater = this.y + 0.6 < this.world.water && floor < this.world.water;
  }

  /** One physics step. `input` supplies the held keys; dt is in seconds. */
  update(dt, input) {
    this.checkWater();

    // Where the player wants to go, in camera-relative terms.
    let forward = 0;
    let strafe = 0;
    if (input.isDown('KeyW') || input.isDown('ArrowUp')) forward += 1;
    if (input.isDown('KeyS') || input.isDown('ArrowDown')) forward -= 1;
    if (input.isDown('KeyD') || input.isDown('ArrowRight')) strafe += 1;
    if (input.isDown('KeyA') || input.isDown('ArrowLeft')) strafe -= 1;
    const length = Math.hypot(forward, strafe);
    if (length > 0) {
      forward /= length;
      strafe /= length;
    }

    const speed = (input.isDown('ShiftLeft') || input.isDown('ShiftRight') ? PLAYER.sprint : PLAYER.speed) * (this.inWater ? 0.6 : 1);
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    const vx = (-sin * forward + cos * strafe) * speed;
    const vz = (-cos * forward - sin * strafe) * speed;

    this.moveHorizontally(vx * dt, vz * dt);

    // Gravity, with a gentle float while swimming.
    if (this.inWater) {
      this.vy += (PLAYER.gravity * 0.16) * dt;
      this.vy = Math.max(this.vy, -2.2);
    } else {
      this.vy -= PLAYER.gravity * dt;
    }

    if (input.wantsJump) {
      input.wantsJump = false;
      if (this.inWater) this.vy = 3.6;
      else if (this.grounded) {
        this.vy = PLAYER.jump;
        this.grounded = false;
      }
    }

    this.moveVertically(this.vy * dt);

    // Grounded is a fact about the ground, not a leftover flag: a block is under the feet or it is not.
    this.grounded = this.vy <= 0 && this.touches(this.x, this.y - 0.08, this.z);

    // Never fall out of the world.
    if (this.y < -8) this.respawn();
  }

  /** Moves sideways, stepping up one block when a low ledge blocks the way. */
  moveHorizontally(dx, dz) {
    if (dx !== 0) {
      if (!this.touches(this.x + dx, this.y, this.z)) {
        this.x += dx;
      } else if (this.grounded && !this.touches(this.x + dx, this.y + 1.02, this.z)) {
        this.x += dx;
        this.y += 1.02;
      }
    }
    if (dz !== 0) {
      if (!this.touches(this.x, this.y, this.z + dz)) {
        this.z += dz;
      } else if (this.grounded && !this.touches(this.x, this.y + 1.02, this.z + dz)) {
        this.z += dz;
        this.y += 1.02;
      }
    }
  }

  /** Gravity and landing: falls until the box meets a block, then rests on top of it. */
  moveVertically(dy) {
    if (dy === 0) return;
    const nextY = this.y + dy;
    if (!this.touches(this.x, nextY, this.z)) {
      this.y = nextY;
      this.grounded = false;
      return;
    }
    if (dy < 0) {
      // Snap to the top of the block that stopped the fall, when that spot is free.
      const landing = Math.floor(nextY) + 1;
      if (landing > this.y - 1.2 && !this.touches(this.x, landing, this.z)) this.y = landing;
      this.vy = 0;
      this.grounded = true;
    } else {
      this.vy = 0;
    }
  }

  /** Puts the player back on the highest nearby ground, for a fall out of the world. */
  respawn() {
    const spawn = this.world.spawnPoint();
    this.x = spawn.x;
    this.y = spawn.y + 0.02;
    this.z = spawn.z;
    this.vy = 0;
  }
}
