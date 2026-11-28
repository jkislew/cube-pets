// Input: held keys for movement, pointer lock for mouse look, and a left click that mines. Keys are
// read as a set so diagonal movement is one direction, not two.

import { PLAYER } from './config.js';

export class Input {
  /**
   * @param {HTMLCanvasElement} canvas the element that takes pointer lock
   * @param {import('./player.js').Player} player whose yaw and pitch the mouse turns
   * @param {(event: MouseEvent) => void} onMine called on a left click while locked
   * @param {(locked: boolean) => void} onLockChange told whenever pointer lock starts or ends
   */
  constructor(canvas, player, onMine, onLockChange = () => {}) {
    this.canvas = canvas;
    this.player = player;
    this.onMine = onMine;
    this.onLockChange = onLockChange;
    this.keys = new Set();
    this.locked = false;
    /** Jump is edge-triggered: set on keydown, cleared once the player has used it. */
    this.wantsJump = false;

    window.addEventListener('keydown', (event) => this.keyDown(event));
    window.addEventListener('keyup', (event) => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.keys.clear());

    canvas.addEventListener('click', () => {
      if (!this.locked) canvas.requestPointerLock?.();
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === canvas;
      if (!this.locked) this.keys.clear();
      this.onLockChange(this.locked);
    });
    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.player.yaw -= event.movementX * PLAYER.lookSpeed;
      this.player.pitch -= event.movementY * PLAYER.lookSpeed;
      this.player.pitch = Math.max(-PLAYER.maxPitch, Math.min(PLAYER.maxPitch, this.player.pitch));
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 0 && this.locked) {
        event.preventDefault();
        this.onMine(event);
      }
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  keyDown(event) {
    this.keys.add(event.code);
    if (event.code === 'Space') {
      this.wantsJump = true;
      event.preventDefault();
    }
    if (event.code.startsWith('Arrow')) event.preventDefault();
  }

  isDown(code) {
    return this.keys.has(code);
  }

  /** Drops every held key, for when the game loses focus or a staged scene takes over. */
  releaseAll() {
    this.keys.clear();
    this.wantsJump = false;
  }
}
