// Deterministic little scenes for ?shot=start|play|end, so the three
// screenshots come from the game's own renderer at a known moment. Nothing
// here changes normal play.

import { WORLD } from './config.js';

export function shotName(params) {
  const value = params.get('shot');
  return value === 'start' || value === 'play' || value === 'end' ? value : null;
}

function ground(world, x, z) {
  const floor = world.floorAt(x, z);
  return Number.isFinite(floor) ? floor : world.plateau + 1;
}

function put(world, x, y, z, id) {
  world.set(Math.floor(x), Math.floor(y), Math.floor(z), id);
}

// A small bloom-and-cloud gate on the path to the Hearth, plus a few placed
// blocks: the screenshot shows building, not only mining.
export function placeScenery(world, name) {
  if (!name) return;
  const cx = Math.floor(world.center.x);
  const cz = Math.floor(world.center.z);
  const gateX = cx + 5;
  const gateZ = cz + 7;

  let beamY = 0;
  for (let dx = -2; dx <= 2; dx++) beamY = Math.max(beamY, world.topAt(gateX + dx, gateZ) + 1);
  for (const dx of [-2, 2]) {
    for (let y = 0; y < 4; y++) put(world, gateX + dx, beamY + y, gateZ, 8);
    put(world, gateX + dx, beamY + 4, gateZ, 6);
  }
  for (let dx = -2; dx <= 2; dx++) put(world, gateX + dx, beamY + 4, gateZ, 8);
  put(world, gateX, beamY + 5, gateZ, 7);
  put(world, gateX - 1, beamY + 5, gateZ, 6);
  put(world, gateX + 1, beamY + 5, gateZ, 6);

  // a little three-step stair up to the gate
  const stepX = gateX - 1;
  const stepZ = gateZ + 3;
  const stepBase = Math.max(world.topAt(stepX, stepZ), world.topAt(stepX, stepZ + 1)) + 1;
  put(world, stepX, stepBase, stepZ, 1);
  put(world, stepX + 1, stepBase, stepZ, 4);
  put(world, stepX, stepBase + 1, stepZ + 1, 1);

  // and a little lantern cairn off to the side
  const cairnX = gateX + 4;
  const cairnZ = gateZ + 1;
  const cairnBase = world.topAt(cairnX, cairnZ) + 1;
  put(world, cairnX, cairnBase, cairnZ, 3);
  put(world, cairnX, cairnBase + 1, cairnZ, 3);
  put(world, cairnX, cairnBase + 2, cairnZ, 7);

  if (name === 'play') {
    // a few blocks placed by hand on the Hearth plaza
    const px = cx + 1;
    const pz = cz + 6;
    put(world, px, world.plateau + 1, pz, 8);
    put(world, px, world.plateau + 2, pz, 8);
    put(world, px, world.plateau + 3, pz, 6);
    put(world, px + 1, world.plateau + 1, pz, 4);
    put(world, px + 2, world.plateau + 1, pz, 4);
    put(world, px + 2, world.plateau + 2, pz, 7);
  }
}

function seedCrowd(pets, world, points) {
  for (const point of points) {
    const y = ground(world, point.x, point.z);
    pets.add(point.kind, point.x, y + 0.36, point.z);
  }
}

// Turn every pet toward the staged camera so their faces are visible.
function faceCamera(pets, orbit) {
  if (!orbit) return;
  const cameraX = orbit.center[0] + Math.cos(orbit.angle) * orbit.radius;
  const cameraZ = orbit.center[2] + Math.sin(orbit.angle) * orbit.radius;
  for (const pet of pets.pets) {
    pet.yaw = Math.atan2(cameraX - pet.x, cameraZ - pet.z);
    pet.happy = 0;
  }
}

export function stage(ctx, name) {
  const { game, world, player, pets, hud } = ctx;
  game.staged = true;
  game.particles = [];
  pets.clear();
  pets.rng = (function () {
    let state = 11;
    return () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  })();

  const cx = world.center.x;
  const cz = world.center.z;
  const kinds = [1, 2, 6, 1, 7, 4, 3, 6, 5, 8, 1, 7, 2, 6, 4, 3, 8, 1];

  if (name === 'start') {
    game.state = 'title';
    game.clock = 0.46;
    game.day = 2;
    game.offered = 7;
    game.warmth = 92;
    game.selected = 5;
    hud.showTitle(true);
    hud.showHud(false);
    hud.hideEnding();
    game.orbit = {
      center: [world.hearth.x, world.plateau + 9.5, world.hearth.z],
      radius: 38,
      height: world.plateau + 7,
      angle: 1.15,
    };
    const points = [];
    for (let i = 0; i < 15; i++) {
      const angle = (i / 15) * Math.PI * 2 + 0.4;
      const radius = 3 + (i % 4) * 0.8;
      points.push({ x: cx + 7 + Math.cos(angle) * radius, z: cz + 8 + Math.sin(angle) * radius, kind: kinds[i % kinds.length] });
    }
    seedCrowd(pets, world, points);
    return;
  }

  if (name === 'play') {
    game.state = 'playing';
    game.clock = 0.435;
    game.day = 2;
    game.offered = 11;
    game.warmth = 67;
    game.selected = 2;
    hud.showTitle(false);
    hud.showHud(true);
    hud.hideEnding();
    player.pos = [cx + 2.2, 0, cz + 4.6];
    player.pos[1] = ground(world, player.pos[0], player.pos[2]);
    player.yaw = Math.atan2(2.2, 4.6);
    player.pitch = 0.13;
    game.orbit = {
      center: [world.hearth.x, world.plateau + 3.8, world.hearth.z],
      radius: 9.5,
      height: world.plateau + 8.2,
      angle: 3.9,
    };
    const points = [];
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const radius = 2.2 + (i % 4) * 0.7;
      const along = i % 7 === 0 ? 1.8 : 1;
      points.push({
        x: world.hearth.x + Math.cos(angle) * radius * along,
        z: world.hearth.z + Math.sin(angle) * radius * along,
        kind: kinds[i % kinds.length],
      });
    }
    // three friends in the foreground, close enough to see their eyes
    for (const [dx, dz, kind] of [[-5.2, -2.4, 7], [-4.1, -0.9, 1], [-3.4, -3.8, 6]]) {
      points.push({ x: world.hearth.x + dx, z: world.hearth.z + dz, kind });
    }
    seedCrowd(pets, world, points);
    faceCamera(pets, game.orbit);
    pets.frozen = true;
    hud.toast('LMB break · RMB place a pet · E offer at the Hearth', 20);
    return;
  }

  // the singing hearth: night, full offerings, the ending card
  game.state = 'won';
  game.clock = 0.80;
  game.day = 3;
  game.offered = WORLD.goal;
  game.warmth = 43;
  game.selected = 6;
  hud.showTitle(false);
  hud.showHud(false);
  player.pos = [cx + 2.4, 0, cz + 4.9];
  player.pos[1] = ground(world, player.pos[0], player.pos[2]);
  player.yaw = Math.atan2(2.4, 4.9);
  player.pitch = 0.02;
  game.orbit = {
    center: [world.hearth.x, world.plateau + 0.9, world.hearth.z],
    radius: 6.8,
    height: world.plateau + 5.6,
    angle: 2.35,
  };
  game.particles = [];
  const points = [];
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2;
    const radius = 2.1 + (i % 3) * 0.55;
    points.push({
      x: world.hearth.x + Math.cos(angle) * radius,
      z: world.hearth.z + Math.sin(angle) * radius,
      kind: kinds[i % kinds.length],
    });
  }
  seedCrowd(pets, world, points);
  faceCamera(pets, game.orbit);
  pets.frozen = true;
  hud.showEnding(true, [
    '24 pets offered · the Hearth is awake',
    'Blocks mined: 61 · Blocks placed: 18',
    'Nights kept warm: 3 · Parade: 16',
  ]);
}
