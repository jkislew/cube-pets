// Keyboard, mouse, wheel and pointer lock. The game reads held keys, one-shot
// key presses and the mouse frame; this module only collects them.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.mine = 0;
    this.place = 0;
    this.wheel = 0;
    this.mineHeld = false;
    this.locked = false;
    this.enabled = true;
    this.onFirstGesture = null;

    window.addEventListener('keydown', (event) => {
      if (event.code === 'Tab') event.preventDefault();
      if (!this.keys.has(event.code)) this.pressed.add(event.code);
      this.keys.add(event.code);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.mineHeld = false;
    });

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.canvas;
      if (!this.locked) this.mineHeld = false;
    });

    canvas.addEventListener('mousedown', (event) => {
      if (!this.enabled) return;
      if (this.onFirstGesture) this.onFirstGesture();
      if (!this.locked) return;
      if (event.button === 0) {
        this.mine++;
        this.mineHeld = true;
      } else if (event.button === 2) {
        this.place++;
      }
    });
    window.addEventListener('mouseup', (event) => {
      if (event.button === 0) this.mineHeld = false;
    });
    canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      this.wheel += Math.sign(event.deltaY);
    }, { passive: false });
    document.addEventListener('mousemove', (event) => {
      if (!this.locked) return;
      this.lookX += event.movementX;
      this.lookY += event.movementY;
    });
  }

  lock() {
    if (!this.locked) {
      const request = this.canvas.requestPointerLock?.();
      if (request && typeof request.catch === 'function') request.catch(() => {});
    }
  }

  unlock() {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  down(code) {
    return this.keys.has(code);
  }

  once(code) {
    if (this.pressed.has(code)) {
      this.pressed.delete(code);
      return true;
    }
    return false;
  }

  takeLook() {
    const out = [this.lookX, this.lookY];
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  takeFrame() {
    const frame = { mine: this.mine, place: this.place, wheel: this.wheel };
    this.mine = 0;
    this.place = 0;
    this.wheel = 0;
    return frame;
  }

  endFrame() {
    this.pressed.clear();
  }
}
