// Every tuning number and colour the game uses, in one place, so the rest of the code reads meanings
// instead of magic values.

/** The island: a SIZE x SIZE grid of voxel columns, DEPTH blocks tall, sea level at WATER. */
export const WORLD = {
  size: 56,
  depth: 26,
  water: 7,
};

/** Block ids stored in the voxel array. 0 is empty air. */
export const BLOCK = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  SAND: 4,
  LOG: 5,
  LEAVES: 6,
};

/** Block colours as [r, g, b] in 0..1: bright, friendly, readable at a distance. */
export const BLOCK_COLORS = {
  [BLOCK.GRASS]: [0.42, 0.78, 0.32],
  [BLOCK.DIRT]: [0.62, 0.44, 0.28],
  [BLOCK.STONE]: [0.62, 0.66, 0.7],
  [BLOCK.SAND]: [0.96, 0.87, 0.62],
  [BLOCK.LOG]: [0.56, 0.36, 0.2],
  [BLOCK.LEAVES]: [0.26, 0.68, 0.34],
};

/** The pet a mined block turns into takes the block's colour, lifted a little so pets pop against it. */
export const PET_LIFT = 1.18;

/** Sky colour, also the fog colour the terrain fades into. */
export const SKY = [0.68, 0.87, 0.98];

/** Water surface colour and how much of it you see through. */
export const WATER_COLOR = [0.24, 0.68, 0.92];
export const WATER_ALPHA = 0.72;

/** Player: a capsule-ish box, meters per second, and a jump that clears one block. */
export const PLAYER = {
  radius: 0.32,
  height: 1.75,
  eye: 1.58,
  speed: 4.8,
  sprint: 7.4,
  jump: 7.4,
  gravity: 24,
  swimSpeed: 3.4,
  reach: 6,
  lookSpeed: 0.0022,
  maxPitch: 1.45,
};

/** Pets: small cubes on the ground that trail behind the player in a loose line. */
export const PETS = {
  size: 0.52,
  spacing: 0.86,
  speed: 4.2,
  hopSeconds: 0.4,
  hopHeight: 0.26,
  trailStep: 0.3,
  trailMax: 420,
  followDistance: 0.12,
  max: 120,
};

/** Terrain generation shape: island radius, hill height, and the noise that roughens it. */
export const ISLAND = {
  shore: 0.64,
  hill: 3.6,
  roughness: 2.4,
  treeCount: 9,
  treeSpacing: 6,
};
