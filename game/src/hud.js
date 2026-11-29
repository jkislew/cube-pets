// All the UI: the title card, the in-game panels, the roster of pet species,
// toasts, the ending screen and the tiny WebAudio sound kit.

import { SPECIES, GOLDEN, cssColor } from './config.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor() {
    this.hearthFill = $('hearth-fill');
    this.hearthCount = $('hearth-count');
    this.clockIcon = $('clock-icon');
    this.clockPhase = $('clock-phase');
    this.clockDay = $('clock-day');
    this.warmthFill = $('warmth-fill');
    this.warmthNum = $('warmth-num');
    this.warmthNote = $('warmth-note');
    this.paradeCount = $('parade-count');
    this.paradePanel = $('parade-panel');
    this.goldNote = $('gold-note');
    this.toastEl = $('toast');
    this.crosshair = $('crosshair');
    this.vignette = $('vignette');
    this.hud = $('hud');
    this.title = $('title');
    this.pause = $('pause');
    this.ending = $('ending');
    this.endingTitle = $('ending-title');
    this.endingText = $('ending-text');
    this.endingStats = $('ending-stats');
    this.toastTimer = 0;
    this.lastCounts = '';
    this.goldIndex = SPECIES.findIndex((block) => block.id === GOLDEN.kind);
    this.buildRoster();
  }

  buildRoster() {
    const roster = $('roster');
    roster.innerHTML = '';
    this.cards = SPECIES.map((block, index) => {
      const card = document.createElement('div');
      card.className = 'pet-card';
      card.innerHTML = `
        <span class="pet-key">${index + 1}</span>
        <span class="pet-swatch" style="background:${cssColor(block.petRgb)}"></span>
        <span class="pet-name">${block.pet}</span>
        <span class="pet-count">0</span>
        <span class="pet-gold">★ 0</span>`;
      roster.appendChild(card);
      return card;
    });
    this.goldCard = this.goldIndex >= 0 ? this.cards[this.goldIndex] : null;
  }

  showHud(show) {
    this.hud.classList.toggle('hidden', !show);
  }

  showTitle(show) {
    this.title.classList.toggle('hidden', !show);
  }

  showPause(show) {
    this.pause.classList.toggle('hidden', !show);
  }

  showEnding(won, stats = []) {
    this.ending.classList.toggle('hidden', false);
    this.ending.classList.toggle('lost', !won);
    this.endingTitle.textContent = won ? 'The Hearth sings' : 'The Gloom took you';
    this.endingText.textContent = won
      ? 'Twenty-four pets curl up inside the stone and the island hums awake. Beneath you, the old roots let go — and the whole refuge floats on, warm and loud with small feet.'
      : 'Your warmth ran out under a starless sky. The pets gather close, but the dark is bigger than the parade. The island will wait for another keeper.';
    this.endingStats.innerHTML = stats.map((line) => `<div>${line}</div>`).join('');
  }

  hideEnding() {
    this.ending.classList.add('hidden');
    this.ending.classList.remove('lost');
  }

  // The roster is eight placeable species; the golden Sparkling shares the
  // Gleam card and is called out there and in the parade panel.
  paintGolden(golden) {
    if (!this.goldCard) return;
    const name = this.goldCard.querySelector('.pet-name');
    const swatch = this.goldCard.querySelector('.pet-swatch');
    const badge = this.goldCard.querySelector('.pet-gold');
    if (golden > 0) {
      name.textContent = 'Sparkling ★';
      swatch.style.background = GOLDEN.hex;
      badge.textContent = `★ ${golden} golden`;
      badge.classList.add('show');
      this.goldCard.classList.add('is-gold');
    } else {
      name.textContent = SPECIES[this.goldIndex].pet;
      swatch.style.background = cssColor(SPECIES[this.goldIndex].petRgb);
      badge.textContent = '★ 0';
      badge.classList.remove('show');
      this.goldCard.classList.remove('is-gold');
    }
  }

  update(state) {
    const { counts, selected, offered, goal, warmth, night, phase, day, pets, nearHearth, golden = 0 } = state;
    this.hearthFill.style.width = `${Math.min(100, (offered / goal) * 100)}%`;
    this.hearthCount.textContent = `${offered} / ${goal} offered`;
    this.clockPhase.textContent = phase;
    this.clockDay.textContent = `Day ${day}`;
    this.clockIcon.textContent = night > 0.55 ? '☾' : night > 0.2 ? '◐' : '☀';
    this.clockIcon.classList.toggle('is-night', night > 0.4);

    const warm = Math.max(0, Math.min(100, warmth));
    this.warmthFill.style.width = `${warm}%`;
    this.warmthFill.style.background = warm > 58 ? 'linear-gradient(90deg,#6fdcb4,#b9f3c4)' : warm > 28 ? 'linear-gradient(90deg,#f4c96b,#ffb37a)' : 'linear-gradient(90deg,#ef6f86,#f7a1a1)';
    this.warmthNum.textContent = Math.round(warm);
    this.warmthNote.textContent = nearHearth
      ? 'The Hearth keeps you warm'
      : night > 0.35
        ? pets > 0
          ? `${pets} pets huddle close`
          : 'No pets to keep you warm'
        : 'The Gloom is sleeping';

    const signature = `${counts.join(',')}|${golden}`;
    if (signature !== this.lastCounts) {
      this.lastCounts = signature;
      SPECIES.forEach((block, index) => {
        this.cards[index].querySelector('.pet-count').textContent = counts[index];
        this.cards[index].classList.toggle('empty', counts[index] === 0);
        this.cards[index].classList.toggle('selected', index === selected);
      });
      this.paintGolden(golden);
    } else {
      this.cards.forEach((card, index) => card.classList.toggle('selected', index === selected));
    }
    this.paradeCount.textContent = pets;
    this.goldNote.textContent = golden > 0 ? `★ ${golden} golden` : '';
    this.goldNote.classList.toggle('hidden', golden === 0);
    this.paradePanel.classList.toggle('in-danger', night > 0.5 && totalOf(counts) < 6);
    this.vignette.style.opacity = `${Math.min(0.92, night * 0.78)}`;
    this.vignette.style.background = warmth < 34
      ? 'radial-gradient(circle at 50% 45%, rgba(30,6,40,0) 35%, rgba(88,12,64,0.88) 100%)'
      : 'radial-gradient(circle at 50% 45%, rgba(10,6,26,0) 35%, rgba(12,8,34,0.85) 100%)';
    this.crosshair.classList.toggle('hot', Boolean(state.targetPet));
    this.crosshair.classList.toggle('cold', Boolean(state.targetBlock) && !state.targetPet);
  }

  toast(text, seconds = 2.6) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = seconds;
  }

  tick(dt) {
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.remove('show');
    }
  }
}

function totalOf(counts) {
  return counts.reduce((a, b) => a + b, 0);
}

export function phaseName(t) {
  if (t < 0.2) return 'Deep night';
  if (t < 0.3) return 'Dawn';
  if (t < 0.47) return 'Morning';
  if (t < 0.57) return 'Afternoon';
  if (t < 0.76) return 'Dusk';
  if (t < 0.88) return 'Night';
  return 'Late night';
}

// ---------------------------------------------------------------- sound

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.noise = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    this.ctx = new Ctor();
    const length = Math.floor(this.ctx.sampleRate * 0.25);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = buffer;
    return this.ctx;
  }

  toggle() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, duration, type = 'sine', volume = 0.05, slide = 0, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  thump(volume = 0.07) {
    const ctx = this.ensure();
    if (!ctx || this.muted || !this.noise) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.16);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
    src.stop(ctx.currentTime + 0.18);
  }

  mine() {
    this.thump(0.05);
    this.tone(180, 0.08, 'square', 0.018, -60);
  }

  place() {
    this.tone(330, 0.06, 'triangle', 0.04, 60);
    this.tone(220, 0.08, 'sine', 0.025, -20, 0.02);
  }

  chirp() {
    this.tone(620, 0.09, 'sine', 0.035, 220);
    this.tone(880, 0.12, 'sine', 0.028, 160, 0.07);
  }

  join() {
    this.tone(520, 0.08, 'sine', 0.025, 180);
    this.tone(760, 0.1, 'sine', 0.02, 120, 0.05);
  }

  gold() {
    this.tone(880, 0.14, 'triangle', 0.035, 260);
    this.tone(1320, 0.2, 'sine', 0.026, 180, 0.09);
    this.tone(1760, 0.26, 'sine', 0.018, 120, 0.18);
  }

  offer(level) {
    const base = 330 * Math.pow(2, (level % 8) / 12);
    this.tone(base, 0.18, 'triangle', 0.04, 0);
    this.tone(base * 1.5, 0.22, 'sine', 0.03, 0, 0.08);
    this.tone(base * 2, 0.3, 'sine', 0.02, 0, 0.16);
  }

  win() {
    [392, 494, 587, 784, 988].forEach((freq, i) => {
      this.tone(freq, 0.5, 'triangle', 0.04, 0, i * 0.12);
    });
  }

  fail() {
    this.tone(220, 0.7, 'sawtooth', 0.035, -120);
    this.tone(164, 1.0, 'sine', 0.04, -60, 0.2);
  }

  step() {
    this.thump(0.012);
  }
}
