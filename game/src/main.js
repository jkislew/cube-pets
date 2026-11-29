// Cube Pets' front door: it builds the island, runs the title/play/ending
// state machine, turns clicks into mining and building, and feeds one scene a
// frame to the renderer.

import { WORLD, SPECIES, BY_ID, PLAYER, GOLDEN, mix } from './config.js';
import { makeRng } from './random.js';
import { World } from './world.js';
import { Renderer, skyForTime } from './renderer.js';
import { Player } from './player.js';
import { Input } from './input.js';
import { PetManager, pushBox } from './pets.js';
import { Hud, Sound, phaseName } from './hud.js';
import * as mat4 from './mat4.js';
import { placeScenery, stage, shotName } from './shots.js';

const canvas = document.getElementById('world');
const params = new URLSearchParams(window.location.search);
let seed = Number(params.get('seed'));
if (!Number.isFinite(seed) || seed <= 0) seed = 7;
seed = Math.floor(seed);
const initialShot = shotName(params);

let world = new World(seed);
let renderer;
try {
  renderer = new Renderer(canvas, world);
} catch (error) {
  const title = document.getElementById('title');
  title.innerHTML = `<div class="title-inner"><h1 class="logo">Cube Pets</h1><p class="lede">${error.message}</p></div>`;
  title.classList.remove('hidden');
  throw error;
}

const player = new Player(world);
const pets = new PetManager(world, seed);
const hud = new Hud();
const input = new Input(canvas);
const sound = new Sound();
const prng = makeRng(seed ^ 0xa53f);

const game = {
  state: 'title',
  staged: false,
  clock: 0.36,
  day: 1,
  offered: 0,
  warmth: 100,
  selected: 0,
  particles: [],
  sparkleTimer: 0,
  cooldown: 0,
  time: 0,
  hit: null,
  targetPet: null,
  orbit: null,
  blocksMined: 0,
  blocksPlaced: 0,
  frames: 0,
  nearHearth: false,
};

function titleOrbit() {
  return {
    center: [world.hearth.x, world.plateau + 2.2, world.hearth.z],
    radius: 30,
    height: world.plateau + 13,
    angle: 0.8,
  };
}

if (initialShot) {
  placeScenery(world, initialShot);
  renderer.build(world);
  player.pos[1] = world.floorAt(player.pos[0], player.pos[2]) || world.plateau + 1;
  if (initialShot === 'start') {
    player.pos = [world.center.x + 8, 0, world.center.z + 9];
    player.pos[1] = world.floorAt(player.pos[0], player.pos[2]) || world.plateau + 1;
  }
  stage({ game, world, player, pets, hud }, initialShot);
} else {
  hud.showTitle(true);
  hud.showHud(false);
  hud.hideEnding();
  hud.showPause(false);
  game.orbit = titleOrbit();
}

window.__cubePets = { game, world, player, pets, hud, input };

// ---------------------------------------------------------------- state changes

function beginRun() {
  if (game.staged) return;
  sound.ensure();
  game.state = 'playing';
  game.orbit = null;
  hud.showTitle(false);
  hud.showPause(false);
  hud.hideEnding();
  hud.showHud(true);
  input.lock();
  hud.toast('Break a block — it becomes a pet that follows you.', 5);
}

function pauseRun() {
  if (game.state !== 'playing' || game.staged) return;
  game.state = 'paused';
  hud.showPause(true);
}

function resumeRun() {
  if (game.state !== 'paused') return;
  game.state = 'playing';
  hud.showPause(false);
  input.lock();
}

function restartRun() {
  seed = (seed + 1) >>> 0;
  world = new World(seed);
  renderer.build(world);
  player.reset(world);
  pets.setWorld(world);
  pets.frozen = false;
  pets.rng = makeRng(seed + 91);
  game.state = 'playing';
  game.staged = false;
  game.orbit = null;
  game.clock = 0.34;
  game.day = 1;
  game.offered = 0;
  game.warmth = 100;
  game.selected = 0;
  game.particles = [];
  game.sparkleTimer = 0;
  game.hit = null;
  game.blocksMined = 0;
  game.blocksPlaced = 0;
  game.cooldown = 0;
  hud.hideEnding();
  hud.showTitle(false);
  hud.showPause(false);
  hud.showHud(true);
  sound.ensure();
  input.lock();
  hud.toast('A new island. A new parade. Keep the Hearth in sight.', 4);
}

function stats() {
  return [
    `Pets offered: ${game.offered} / ${WORLD.goal}`,
    `Blocks mined: ${game.blocksMined} · placed: ${game.blocksPlaced}`,
    `Days on the island: ${game.day}`,
    `Parade at the end: ${pets.total()}`,
  ];
}

function winRun() {
  if (game.state !== 'playing') return;
  game.state = 'won';
  hud.showEnding(true, stats());
  input.unlock();
  sound.win();
}

function loseRun() {
  if (game.state !== 'playing') return;
  game.state = 'lost';
  hud.showEnding(false, stats());
  input.unlock();
  sound.fail();
}

// ---------------------------------------------------------------- particles

function burst(x, y, z, color, count, power, heart = false, glow = 0) {
  for (let i = 0; i < count; i++) {
    const angle = prng() * Math.PI * 2;
    const speed = power * (0.25 + prng() * 0.85);
    const life = heart ? 0.9 + prng() * 0.6 : 0.45 + prng() * 0.5;
    game.particles.push({
      x, y, z,
      vx: Math.cos(angle) * speed * (heart ? 0.6 : 1),
      vy: heart ? 1.6 + prng() * 1.6 : 1.5 + prng() * 2.4,
      vz: Math.sin(angle) * speed * (heart ? 0.6 : 1),
      life,
      max: life,
      size: heart ? 0.055 + prng() * 0.04 : 0.05 + prng() * 0.06,
      color,
      glow: heart ? 0.35 : glow,
      gravity: heart ? -0.7 : 17,
    });
  }
}

// Ambient gold for the Hearth and the parade: a slow, sparse drift of warm
// sparks. Spawning a couple a second keeps the particle list cheap.
function spawnAmbientSparkles(dt) {
  game.sparkleTimer -= dt;
  if (game.sparkleTimer > 0) return;
  game.sparkleTimer = 0.4 + prng() * 0.35;
  if (game.particles.length > 200) return;
  const h = world.hearth;
  const parade = pets.pets;
  const pet = parade.length > 0 && prng() < 0.6 ? parade[Math.floor(prng() * parade.length)] : null;
  let x, y, z;
  if (pet) {
    x = pet.x + (prng() - 0.5) * 0.9;
    y = pet.y + 0.3 + prng() * 0.4;
    z = pet.z + (prng() - 0.5) * 0.9;
  } else {
    const angle = prng() * Math.PI * 2;
    const radius = 0.9 + prng() * 1.6;
    x = h.x + Math.cos(angle) * radius;
    y = h.baseY + 1.5 + prng() * 2.2;
    z = h.z + Math.sin(angle) * radius;
  }
  const life = 2.2 + prng() * 1.8;
  game.particles.push({
    x, y, z,
    vx: (prng() - 0.5) * 0.16,
    vy: 0.22 + prng() * 0.2,
    vz: (prng() - 0.5) * 0.16,
    life,
    max: life,
    size: 0.022 + prng() * 0.016,
    color: [1.0, 0.86, 0.5],
    glow: 1,
    gravity: 0,
  });
}

// A little "z" over a pet that has been still for a while after dark: three
// stacked bars that drift up and fade. It rides the same particle list.
function spawnSleepZs(night) {
  if (night < 0.45) return;
  for (const pet of pets.pets) {
    if (pet.idle < 8 || pet.zTimer > 0) continue;
    pet.zTimer = 3.3 + prng() * 3.4;
    const yaw = player.yaw;
    game.particles.push({
      shape: 'z',
      x: pet.x,
      y: pet.y + 0.6,
      z: pet.z,
      vx: 0.05,
      vy: 0.55,
      vz: 0.02,
      life: 2.4,
      max: 2.4,
      size: 0.09 + prng() * 0.03,
      color: [0.74, 0.83, 1.0],
      glow: 0.5,
      gravity: -0.18,
      yaw,
      right: [Math.cos(yaw), -Math.sin(yaw)],
    });
  }
}

function updateParticles(dt) {
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      game.particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= p.gravity * dt;
  }
}

function pushSleepZ(out, p, scale) {
  const rx = p.right ? p.right[0] : 1;
  const rz = p.right ? p.right[1] : 0;
  const step = scale * 1.1;
  const bar = (ox, oy, halfX, halfY) => pushBox(
    out,
    p.x + rx * ox, p.y + oy, p.z + rz * ox,
    halfX, halfY, scale * 0.2,
    p.yaw ?? 0, p.color, p.glow, 1.25,
  );
  bar(step, scale * 0.85, scale * 1.3, scale * 0.22);
  bar(0, 0, scale * 1.05, scale * 0.22);
  bar(-step, -scale * 0.85, scale * 1.3, scale * 0.22);
}

function particleGeometry() {
  const out = [];
  for (const p of game.particles) {
    const scale = p.size * Math.max(0.25, p.life / p.max);
    if (p.shape === 'z') {
      pushSleepZ(out, p, scale);
      continue;
    }
    pushBox(out, p.x, p.y, p.z, scale, scale, scale, p.life * 3, p.color, p.glow, 1.1);
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------- actions

function nearHearth() {
  const dx = player.pos[0] - world.hearth.x;
  const dz = player.pos[2] - world.hearth.z;
  return Math.hypot(dx, dz) < 6.6 && Math.abs(player.pos[1] - world.hearth.baseY) < 9;
}

function pickPet(eye, dir) {
  let best = null;
  let bestAlong = Infinity;
  for (const pet of pets.pets) {
    const vx = pet.x - eye[0];
    const vy = (pet.y + 0.05) - eye[1];
    const vz = pet.z - eye[2];
    const along = vx * dir[0] + vy * dir[1] + vz * dir[2];
    if (along < 0.35 || along > 5.2) continue;
    const px = vx - dir[0] * along;
    const py = vy - dir[1] * along;
    const pz = vz - dir[2] * along;
    const off = Math.hypot(px, py, pz);
    if (off < 0.42 && along < bestAlong) {
      best = pet;
      bestAlong = along;
    }
  }
  return best;
}

function petOne(pet) {
  if (!pet) return;
  pet.happy = 1.5;
  game.warmth = Math.min(100, game.warmth + 1.5);
  burst(pet.x, pet.y + 0.5, pet.z, [1.0, 0.55, 0.66], 4, 1.2, true);
  sound.chirp();
  hud.toast(`${pet.golden ? GOLDEN.name : BY_ID[pet.kind].pet} wiggles happily.`, 1.6);
}

function mineBlock() {
  const hit = game.hit;
  if (!hit) return;
  if (hit.id === 9) {
    hud.toast('Hearthstone hums. It will not break.', 1.8);
    sound.thump(0.02);
    return;
  }
  const block = BY_ID[hit.id];
  world.set(hit.x, hit.y, hit.z, 0);
  renderer.rebuildAround(world, hit.x, hit.z);
  const pet = pets.add(hit.id, hit.x + 0.5, hit.y + 0.55, hit.z + 0.5);
  const center = [hit.x + 0.5, hit.y + 0.5, hit.z + 0.5];
  burst(center[0], center[1], center[2], block.petRgb, 8, 2.6, false, block.glow);
  sound.mine();
  sound.join();
  game.blocksMined++;
  game.hit = null;
  if (pet && pet.golden) {
    // the rare one: warm gold, a halo of sparks, worth three offerings
    burst(center[0], center[1], center[2], GOLDEN.body, 16, 2.4, false, 1);
    burst(center[0], center[1] + 0.4, center[2], GOLDEN.trim, 6, 1.6, true);
    sound.gold();
    hud.toast('A Golden Sparkling! It counts as 3 offerings at the Hearth.', 5.4);
  } else if (game.blocksMined === 1) {
    hud.toast('That block hopped up as a pet. Your parade begins.', 4.2);
  }
}

function placeSelected() {
  const species = SPECIES[game.selected];
  const counts = pets.counts();
  if (counts[game.selected] <= 0) {
    hud.toast(`No ${species.pet}s yet — mine ${species.name} first.`, 2.4);
    sound.thump(0.02);
    return;
  }
  // A golden Sparkling is far too precious to be laid down as masonry.
  const index = pets.pets.findIndex((pet) => pet.kind === species.id && !pet.golden);
  if (index < 0) {
    hud.toast(`Your ${GOLDEN.name} will not be set down as a block.`, 2.8);
    sound.thump(0.02);
    return;
  }
  const hit = game.hit;
  if (!hit) {
    hud.toast('Aim at a block face to place a pet.', 2);
    return;
  }
  const x = hit.x + hit.normal[0];
  const y = hit.y + hit.normal[1];
  const z = hit.z + hit.normal[2];
  if (!world.inside(x, y, z) || world.get(x, y, z) !== 0) return;

  const half = PLAYER.width / 2;
  const overlaps =
    player.pos[0] + half > x && player.pos[0] - half < x + 1 &&
    player.pos[1] + PLAYER.height > y && player.pos[1] < y + 1 &&
    player.pos[2] + half > z && player.pos[2] - half < z + 1;
  if (overlaps) {
    hud.toast('Too close — that would wall you in.', 2);
    return;
  }

  world.set(x, y, z, species.id);
  renderer.rebuildAround(world, x, z);
  pets.pets.splice(index, 1);
  burst(x + 0.5, y + 0.5, z + 0.5, species.petRgb, 6, 1.9, true);
  sound.place();
  game.blocksPlaced++;
  game.hit = null;
}

function offerPet() {
  if (!nearHearth()) {
    hud.toast('Carry a pet to the Hearth to offer it.', 2.2);
    return;
  }
  if (pets.pets.length === 0) {
    hud.toast('Your parade is empty — break a block first.', 2.2);
    return;
  }
  const pet = pets.pets[pets.pets.length - 1];
  const worth = pet.golden ? GOLDEN.offerings : 1;
  pets.remove(pet);
  game.offered = Math.min(WORLD.goal, game.offered + worth);
  game.warmth = Math.min(100, game.warmth + (pet.golden ? 9 : 5));
  burst(pet.x, pet.y + 0.4, pet.z, pet.golden ? GOLDEN.body : [1.0, 0.72, 0.78], pet.golden ? 16 : 8, 1.7, true);
  for (let i = 0; i < 12; i++) {
    const angle = prng() * Math.PI * 2;
    game.particles.push({
      x: world.hearth.x + Math.cos(angle) * 0.4,
      y: world.hearth.baseY + 1.5 + prng() * 2,
      z: world.hearth.z + Math.sin(angle) * 0.4,
      vx: Math.cos(angle) * 0.8,
      vy: 1.2 + prng() * 2,
      vz: Math.sin(angle) * 0.8,
      life: 1.4,
      max: 1.4,
      size: 0.05,
      color: pet.golden ? GOLDEN.trim : [0.8, 1.0, 0.9],
      glow: 0.9,
      gravity: -0.4,
    });
  }
  if (pet.golden) sound.gold();
  sound.offer(game.offered);
  const name = pet.golden ? GOLDEN.name : BY_ID[pet.kind].pet;
  hud.toast(`${name} offered — ${game.offered} / ${WORLD.goal}`, 2.4);
  if (game.offered >= WORLD.goal) winRun();
}

// ---------------------------------------------------------------- update

function updatePlaying(dt) {
  const [lookX, lookY] = input.takeLook();
  if (input.locked) player.look(lookX, lookY);
  const frame = input.takeFrame();

  player.update(dt, input);
  if (player.fellOut) {
    player.fellOut = false;
    player.spawnAt(world);
    game.warmth = Math.max(0, game.warmth - 10);
    hud.toast('The void spat you back, a little colder.', 2.6);
  }

  const previous = game.clock;
  game.clock += dt / WORLD.cycle;
  if (game.clock >= 1) {
    game.clock -= 1;
    game.day++;
  } else if (previous < 0.3 && game.clock >= 0.3) {
    hud.toast('The sun is up. The Gloom has gone quiet.', 2.4);
  }

  if (frame.wheel !== 0) {
    game.selected = (game.selected + (frame.wheel > 0 ? 1 : -1) + SPECIES.length) % SPECIES.length;
  }
  for (let i = 0; i < SPECIES.length; i++) {
    if (input.once(`Digit${i + 1}`)) game.selected = i;
  }
  if (input.once('KeyM')) {
    const muted = sound.toggle();
    hud.toast(muted ? 'Sound off' : 'Sound on', 1.2);
  }

  const eye = player.eye();
  const dir = player.forward();
  game.hit = world.raycast(eye, dir, PLAYER.reach);
  game.targetPet = pickPet(eye, dir);

  game.cooldown -= dt;
  const wantsMine = input.mineHeld || frame.mine > 0;
  if (wantsMine && game.cooldown <= 0) {
    game.cooldown = 0.24;
    if (game.targetPet) petOne(game.targetPet);
    else mineBlock();
  }
  if (frame.place > 0) placeSelected();
  if (input.once('KeyF')) {
    const pet = pets.nearest(eye, 4.6);
    if (pet) petOne(pet);
    else hud.toast('No pet is close enough to pet.', 1.8);
  }
  if (input.once('KeyE')) offerPet();

  pets.update(dt, player);

  const sky = skyForTime(game.clock);
  spawnAmbientSparkles(dt);
  spawnSleepZs(sky.night);

  game.nearHearth = nearHearth();
  if (game.nearHearth) {
    game.warmth += 15 * dt;
  } else {
    const heat = Math.min(6.2, pets.paradeWarmth() * 0.145);
    const chill = sky.night * 5.5;
    game.warmth += (heat + (1 - sky.night) * 1.7 - chill) * dt;
  }
  game.warmth = Math.max(0, Math.min(100, game.warmth));
  if (game.warmth <= 0.01) loseRun();
}

function updateHud() {
  const sky = skyForTime(game.clock);
  const counts = pets.counts();
  hud.update({
    counts,
    selected: game.selected,
    offered: game.offered,
    goal: WORLD.goal,
    warmth: game.warmth,
    night: sky.night,
    phase: phaseName(game.clock),
    day: game.day,
    pets: pets.total(),
    golden: pets.goldenCount(),
    nearHearth: game.nearHearth,
    targetPet: game.targetPet,
  });
  const hint = document.getElementById('hint');
  let text = 'WASD walk · LMB mine · RMB place · F pet · E offer';
  if (game.targetPet) text = 'LMB pet this little one';
  else if (game.nearHearth && pets.total() > 0) text = 'E offer a pet to the Hearth';
  else if (game.hit && game.hit.id !== 9 && pets.counts()[game.selected] > 0) text = 'RMB place a pet as a block';
  if (hint.textContent !== text) hint.textContent = text;
}

// ---------------------------------------------------------------- scenery geometry

function hearthGeometry() {
  const out = [];
  const h = world.hearth;
  const level = game.offered / WORLD.goal;
  const t = game.time;
  const bob = Math.sin(t * 1.4) * 0.12;
  const size = 0.24 + level * 0.2;
  pushBox(out, h.x, h.baseY + 3.5 + bob, h.z, size, size, size, t * 0.7, [0.76, 1.0, 0.9], 1, 1.1);
  pushBox(out, h.x, h.baseY + 4.05 + bob * 1.4, h.z, size * 0.62, size * 0.62, size * 0.62, -t * 0.9, [1.0, 0.93, 0.76], 1, 1.1);

  const sparks = 8 + Math.round(level * 12);
  for (let i = 0; i < sparks; i++) {
    const angle = t * 0.7 + i * 2.399;
    const radius = 0.7 + level * 1.2;
    const rise = (t * 0.35 + i * 0.137) % 1;
    const y = h.baseY + 1.2 + rise * 3.4;
    const s = 0.035 + (1 - rise) * 0.045;
    pushBox(out, h.x + Math.cos(angle) * radius, y, h.z + Math.sin(angle) * radius, s, s, s, angle, [0.85, 1.0, 0.86], 1, 1.1);
  }

  // the warm ring around the plinth
  const ring = 1.4 + level * 0.7;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    pushBox(
      out,
      h.x + Math.cos(angle) * ring,
      h.baseY + 1.02,
      h.z + Math.sin(angle) * ring,
      0.22, 0.012, 0.22,
      0,
      [0.55, 0.95, 0.78],
      1,
      1.1,
    );
  }
  return new Float32Array(out);
}

function highlightGeometry() {
  if (!game.hit) return new Float32Array(0);
  const { x, y, z } = game.hit;
  const a = 0.002;
  const lo = [x - a, y - a, z - a];
  const hi = [x + 1 + a, y + 1 + a, z + 1 + a];
  const corners = [];
  for (let i = 0; i < 8; i++) {
    corners.push([
      i & 1 ? hi[0] : lo[0],
      i & 2 ? hi[1] : lo[1],
      i & 4 ? hi[2] : lo[2],
    ]);
  }
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  const out = [];
  const color = [1.0, 0.93, 0.72];
  for (const [i, j] of edges) {
    out.push(corners[i][0], corners[i][1], corners[i][2], color[0], color[1], color[2], 0.65);
    out.push(corners[j][0], corners[j][1], corners[j][2], color[0], color[1], color[2], 0.65);
  }
  return new Float32Array(out);
}

// ---------------------------------------------------------------- draw

function draw() {
  const sky = skyForTime(game.clock);
  let eyeX, eyeY, eyeZ, yaw, pitch;

  if (game.orbit) {
    const o = game.orbit;
    eyeX = o.center[0] + Math.cos(o.angle) * o.radius;
    eyeZ = o.center[2] + Math.sin(o.angle) * o.radius;
    eyeY = o.height;
    const dx = o.center[0] - eyeX;
    const dy = o.center[1] - eyeY;
    const dz = o.center[2] - eyeZ;
    const horizontal = Math.hypot(dx, dz);
    yaw = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, horizontal);
  } else {
    const eye = player.eye();
    const bob = player.onGround ? Math.sin(player.walkTime * 2.1) * 0.03 : 0;
    eyeX = eye[0];
    eyeY = eye[1] + bob;
    eyeZ = eye[2];
    yaw = player.yaw;
    pitch = player.pitch;
  }

  const view = mat4.multiply(
    mat4.multiply(mat4.rotateX(-pitch), mat4.rotateY(-yaw)),
    mat4.translate(-eyeX, -eyeY, -eyeZ),
  );

  const fogColor = mix(sky.horizon, sky.zenith, 0.35);
  const dynamic = [
    pets.buildGeometry(),
    particleGeometry(),
    hearthGeometry(),
  ];

  renderer.render({
    view,
    eye: [eyeX, eyeY, eyeZ],
    sky,
    fogColor,
    fogNear: 34,
    fogFar: 125,
    dynamic,
    lines: highlightGeometry(),
    fov: 1.2,
  });
}

// ---------------------------------------------------------------- events

document.getElementById('start').addEventListener('click', beginRun);
document.getElementById('restart').addEventListener('click', restartRun);
document.getElementById('resume').addEventListener('click', resumeRun);
canvas.addEventListener('click', () => {
  if (game.state === 'paused') resumeRun();
});
document.addEventListener('pointerlockchange', () => {
  if (!game.staged && game.state === 'playing' && !document.pointerLockElement) pauseRun();
});

// ---------------------------------------------------------------- loop

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  game.time += dt;

  if (game.state === 'playing' && !game.staged) {
    updatePlaying(dt);
  } else {
    if (game.orbit) game.orbit.angle += dt * 0.035;
    input.takeLook();
    input.takeFrame();
    pets.update(dt, player);
    if (game.state === 'title' && !initialShot) {
      game.clock += dt / (WORLD.cycle * 3);
      if (game.clock >= 1) game.clock -= 1;
    }
  }
  input.endFrame();

  updateParticles(dt);
  hud.tick(dt);
  updateHud();
  draw();

  if (initialShot && game.frames === 4) window.__shotReady = true;
  game.frames++;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
