// The keeper: first-person movement, block collision, falling and the camera
// basis (eye, forward, right) that the rest of the game reads.

import { PLAYER } from './config.js';

export class Player {
  constructor(world) {
    this.world = world;
    this.pos = [0, 0, 0];
    this.vel = [0, 0, 0];
    this.yaw = 0;
    this.pitch = 0;
    this.onGround = false;
    this.fellOut = false;
    this.walkTime = 0;
    this.spawnAt(world);
  }

  spawnAt(world) {
    this.world = world;
    this.pos = [world.spawn.x, world.spawn.y, world.spawn.z];
    this.vel = [0, 0, 0];
    const dx = world.hearth.x - this.pos[0];
    const dz = world.hearth.z - this.pos[2];
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = -0.08;
    this.fellOut = false;
  }

  reset(world) {
    this.spawnAt(world);
  }

  eye() {
    return [this.pos[0], this.pos[1] + PLAYER.eye, this.pos[2]];
  }

  forward() {
    const cp = Math.cos(this.pitch);
    return [-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp];
  }

  flatForward() {
    return [-Math.sin(this.yaw), 0, -Math.cos(this.yaw)];
  }

  right() {
    return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)];
  }

  look(dx, dy) {
    this.yaw -= dx * 0.0024;
    this.pitch -= dy * 0.0022;
    const limit = Math.PI / 2 - 0.02;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  // Does the player's box overlap a solid block at this foot position?
  collides(x, y, z) {
    const half = PLAYER.width / 2;
    const x0 = Math.floor(x - half + 0.001);
    const x1 = Math.floor(x + half - 0.001);
    const y0 = Math.floor(y + 0.001);
    const y1 = Math.floor(y + PLAYER.height - 0.001);
    const z0 = Math.floor(z - half + 0.001);
    const z1 = Math.floor(z + half - 0.001);
    for (let bx = x0; bx <= x1; bx++) {
      for (let by = y0; by <= y1; by++) {
        for (let bz = z0; bz <= z1; bz++) {
          if (this.world.isSolid(bx, by, bz)) return true;
        }
      }
    }
    return false;
  }

  update(dt, input, control = null) {
    const world = this.world;
    const forwardInput = (input.down('KeyW') ? 1 : 0) - (input.down('KeyS') ? 1 : 0);
    const sideInput = (input.down('KeyD') ? 1 : 0) - (input.down('KeyA') ? 1 : 0);
    const sprint = input.down('ShiftLeft') || input.down('ShiftRight');
    const speed = sprint ? PLAYER.sprint : PLAYER.walk;
    const f = this.flatForward();
    const r = this.right();
    let wishX = f[0] * forwardInput + r[0] * sideInput;
    let wishZ = f[2] * forwardInput + r[2] * sideInput;
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 1) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }
    const moving = wishLen > 0.01;

    const accel = this.onGround ? 14 : 6;
    this.vel[0] += (wishX * speed - this.vel[0]) * Math.min(1, accel * dt);
    this.vel[2] += (wishZ * speed - this.vel[2]) * Math.min(1, accel * dt);

    const jumpHeld = control?.jump ?? (input.down('Space') || input.down('KeyZ'));
    if (jumpHeld && this.onGround) {
      this.vel[1] = PLAYER.jump;
      this.onGround = false;
    }
    this.vel[1] -= PLAYER.gravity * dt;
    if (this.vel[1] < -32) this.vel[1] = -32;

    this.moveAxis(1, this.vel[1] * dt);
    if (this.onGround && !jumpHeld) this.vel[1] = Math.min(this.vel[1], 0);

    this.onGround = false;
    this.moveAxis(0, this.vel[0] * dt);
    this.moveAxis(2, this.vel[2] * dt);

    if (!this.collides(this.pos[0], this.pos[1] - 0.06, this.pos[2])) {
      this.onGround = false;
    } else {
      this.onGround = true;
    }

    if (moving && this.onGround) {
      this.walkTime += dt * (sprint ? 11 : 7.5);
    } else {
      this.walkTime += dt * 1.2;
    }

    if (this.pos[1] < -14) this.fellOut = true;
  }

  moveAxis(axis, amount) {
    if (amount === 0) return;
    if (axis === 1) {
      const next = this.pos[1] + amount;
      if (!this.collides(this.pos[0], next, this.pos[2])) {
        this.pos[1] = next;
      } else {
        if (amount < 0) {
          // Land on top of the block cell we tried to enter, never inside it.
          this.pos[1] = Math.ceil(next + 0.0001);
          this.onGround = true;
        }
        this.vel[1] = 0;
      }
      return;
    }

    const next = axis === 0 ? [this.pos[0] + amount, this.pos[1], this.pos[2]] : [this.pos[0], this.pos[1], this.pos[2] + amount];
    if (!this.collides(next[0], next[1], next[2])) {
      this.pos[0] = next[0];
      this.pos[2] = next[2];
      return;
    }

    // a friendly little step up onto one block
    if (this.onGround) {
      const stepped = [next[0], this.pos[1] + 1.02, next[2]];
      if (!this.collides(stepped[0], stepped[1], stepped[2]) && !this.collides(this.pos[0], this.pos[1] + 1.02, this.pos[2])) {
        this.pos[0] = stepped[0];
        this.pos[1] = stepped[1];
        this.pos[2] = stepped[2];
        return;
      }
    }
    if (axis === 0) this.vel[0] = 0;
    else this.vel[2] = 0;
  }
}
