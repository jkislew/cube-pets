// The overlay: the pet counter, the controls line, the crosshair and the start card. DOM only, so the
// game's text stays crisp at any size and a screenshot shows exactly what a player sees.

export class Hud {
  constructor() {
    this.counter = document.getElementById('pets-count');
    this.card = document.getElementById('start-card');
    this.crosshair = document.getElementById('crosshair');
    this.root = document.getElementById('hud');
    this.shown = -1;
  }

  /** "Pets following: N", written only when the number changes. */
  setPets(count) {
    if (count === this.shown) return;
    this.shown = count;
    if (this.counter) this.counter.textContent = String(count);
  }

  /** The start card covers the view until the player clicks in (and stays up for a staged cover). */
  showCard(show) {
    this.card?.classList.toggle('hidden', !show);
    this.crosshair?.classList.toggle('hidden', show);
    document.body.classList.toggle('playing', !show);
  }

  /** Keeps the crosshair out of the way while the mouse is loose. */
  setLocked(locked) {
    this.crosshair?.classList.toggle('hidden', !locked);
    if (this.root) this.root.classList.toggle('muted', !locked);
  }
}
