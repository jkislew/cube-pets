// Cube Pets' entry point: build the seeded island, put the player on it, then run one frame loop that
// updates physics and pets, draws a frame, and keeps the counter honest. Everything else lives in its
// own module; this file is only the wiring.

import { PLAYER } from './config.js';
import { Hud } from './hud.js';
import { Input } from './input.js';
import { PetFlock } from './pets.js';
import { Player } from './player.js';
import { Renderer } from './renderer.js';
import { buildTerrain, buildWater } from './mesher.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 7;
const shot = params.get('shot');

const canvas = document.getElementById('view');
const hud = new Hud();

let renderer;
try {
  renderer = new Renderer(canvas);
} catch (error) {
  document.body.innerHTML = `<p style="padding:2rem;font:16px system-ui">Cube Pets needs WebGL, and this browser did not give it one.<br><code>${String(error.message)}</code></p>`;
  throw error;
}

const world = new World(seed);
const player = new Player(world);
const pets = new PetFlock();
const camera = { position: [0, 0, 0], yaw: 0, pitch: 0, fov: (74 * Math.PI) / 180 };

/** Rebuilds the static buffers after the island changes. */
function remesh() {
  renderer.setTerrain(buildTerrain(world));
  renderer.setWater(buildWater(world));
}

/** Mines the block under the crosshair and turns it into a pet. */
function mine() {
  const hit = world.raycast(player.eyePosition(), player.forward(), PLAYER.reach);
  if (hit === null) return;
  if (!world.set(hit.x, hit.y, hit.z, 0)) return;
  pets.add(hit.x + 0.5, hit.z + 0.5, hit.block, world);
  remesh();
  hud.setPets(pets.length);
}

const input = new Input(
  canvas,
  player,
  mine,
  (locked) => {
    hud.showCard(!locked);
    hud.setLocked(locked);
    if (!locked) input.releaseAll();
  },
);

remesh();

// A handle for the browser console (and the tools/ scripts): the live world, player and flock.
window.__cubePets = { world, player, pets, camera, renderer, mine };

// A staged screenshot freezes the simulation: the scene is posed, drawn, and then left alone so the
// capture is exactly what the staging chose.
let paused = false;
let shotFrames = 0;
if (shot === 'start' || shot === 'play' || shot === 'end') {
  stageShot(shot, world, player, pets, hud);
  remesh();
  paused = true;
  // The cover keeps the card and hides the crosshair; play and end are gameplay stills.
  hud.setLocked(shot !== 'start');
  hud.setPets(pets.length);
  window.__shotReady = false;
} else {
  hud.showCard(true);
  hud.setLocked(false);
}

let previous = performance.now();

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - previous) / 1000));
  previous = now;

  if (!paused) {
    player.update(dt, input);
    pets.update(dt, player, world);
    hud.setPets(pets.length);
  }

  camera.position = player.eyePosition();
  camera.yaw = player.yaw;
  camera.pitch = player.pitch;
  renderer.render(camera, pets.pets);

  // Two frames drawn: the first uploads and paints, the second proves it stayed painted.
  if (shot !== null && !window.__shotReady && ++shotFrames >= 2) window.__shotReady = true;
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
