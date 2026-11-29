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
    // explicit false keeps every staged pet ordinary unless it asks for gold
    pets.add(point.kind, point.x, y + 0.36, point.z, { golden: point.golden === true });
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
    // Dusk: the sun sits low and everything is lit gold. The parade is out
    // crossing the slate plateau on the way to the Hearth, with two goldens in
    // the line and one close enough to see its crown. The HUD stays up.
    game.state = 'playing';
    game.clock = 0.73;
    game.day = 2;
    game.offered = 14;
    game.warmth = 78;
    game.selected = 6;
    hud.showTitle(false);
    hud.showHud(true);
    hud.hideEnding();
    hud.showPause(false);
    player.pos = [cx + 2.2, 0, cz + 4.6];
    player.pos[1] = ground(world, player.pos[0], player.pos[2]);
    player.yaw = Math.atan2(2.2, 4.6);
    player.pitch = 0.13;
    game.orbit = {
      center: [world.hearth.x, world.plateau + 2.4, world.hearth.z],
      radius: 10.6,
      height: world.plateau + 8.0,
      angle: 4.02,
    };

    // a serpentine procession right across the stone
    const points = [];
    const crowd = 13;
    for (let i = 0; i < crowd; i++) {
      const f = i / (crowd - 1);
      const edge = f * 2 - 1;
      points.push({
        x: world.hearth.x + edge * 4.8,
        z: world.hearth.z + Math.sin(f * Math.PI * 2.3) * 1.4,
        kind: kinds[i % kinds.length],
        golden: kinds[i % kinds.length] === 7 && (i === 4 || i === 11),
      });
    }

    // three friends closer to the camera, so faces and the gold crown read
    const dirX = Math.cos(game.orbit.angle);
    const dirZ = Math.sin(game.orbit.angle);
    const toward = [dirX * 3.0, dirZ * 3.0];
    const side = [-dirZ * 1.5, dirX * 1.5];
    const near = [
      { x: world.hearth.x + toward[0] + side[0], z: world.hearth.z + toward[1] + side[1], kind: 7, golden: true },
      { x: world.hearth.x + toward[0], z: world.hearth.z + toward[1], kind: 6 },
      { x: world.hearth.x + toward[0] - side[0], z: world.hearth.z + toward[1] - side[1], kind: 1 },
    ];
    points.push(...near);

    seedCrowd(pets, world, points);
    faceCamera(pets, game.orbit);
    pets.frozen = true;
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
