// Static tables for Cube Pets: the island's size, its block species and the
// palette every other module shares. Nothing here runs game logic.

export const WORLD = {
  sizeX: 96,
  sizeY: 48,
  sizeZ: 96,
  chunk: 16,
  cycle: 214, // seconds for one full day
  goal: 24, // offerings that wake the Hearth
  lensGoal: 24,
};

// The rare Gleam variant. Mining a Gleam block rolls this; a golden Sparkling is
// worth several offerings at the Hearth, warms the parade more, and refuses to
// be placed back down as a block.
export const GOLDEN = {
  kind: 7, // the species it is a variant of: Gleam / Sparkling
  name: 'Golden Sparkling',
  chance: 1 / 12,
  offerings: 3,
  warmth: 2.4, // parade-warmth weight (an ordinary pet weighs 1)
  body: [1.0, 0.76, 0.28],
  trim: [1.0, 0.93, 0.6],
  hex: '#ffc247',
};

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// ids are the stored block bytes. Each species (everything but the Hearth)
// can become a pet; a pet can be placed back down as its block.
const TABLE = [
  { id: 0, key: 'air', name: 'Air' },
  {
    id: 1,
    key: 'sward',
    name: 'Sward',
    pet: 'Mossling',
    top: '#8fd671',
    side: '#a9764b',
    bottom: '#8a5f3d',
    warmth: 1.0,
  },
  {
    id: 2,
    key: 'loam',
    name: 'Loam',
    pet: 'Grumpling',
    top: '#9c6b46',
    side: '#946441',
    bottom: '#7d5537',
    warmth: 1.0,
  },
  {
    id: 3,
    key: 'slate',
    name: 'Slate',
    pet: 'Stoneling',
    top: '#8a94a8',
    side: '#7b8498',
    bottom: '#666f83',
    warmth: 1.1,
  },
  {
    id: 4,
    key: 'dune',
    name: 'Dune',
    pet: 'Sandling',
    top: '#ecd7a2',
    side: '#e2cb93',
    bottom: '#cbb07a',
    warmth: 0.9,
  },
  {
    id: 5,
    key: 'bark',
    name: 'Bark',
    pet: 'Barkling',
    top: '#86603e',
    side: '#7b5637',
    bottom: '#684730',
    warmth: 1.0,
  },
  {
    id: 6,
    key: 'bloom',
    name: 'Bloom',
    pet: 'Bloomling',
    top: '#f7aecb',
    side: '#ea9ec0',
    bottom: '#c986a7',
    warmth: 1.3,
  },
  {
    id: 7,
    key: 'gleam',
    name: 'Gleam',
    pet: 'Sparkling',
    top: '#99f4d9',
    side: '#81e8cf',
    bottom: '#66cbb8',
    glow: 0.95,
    warmth: 2.0,
  },
  {
    id: 8,
    key: 'cloud',
    name: 'Cloud',
    pet: 'Puffling',
    top: '#f6f8ff',
    side: '#e8edfa',
    bottom: '#cdd6ea',
    glow: 0.25,
    warmth: 0.7,
  },
  {
    id: 9,
    key: 'hearth',
    name: 'Hearthstone',
    pet: null,
    top: '#453f63',
    side: '#3a3554',
    bottom: '#2c2941',
    solid: true,
  },
];

export const BLOCKS = TABLE.map((entry) => {
  if (entry.key === 'air') return { ...entry, solid: false };
  return {
    ...entry,
    solid: true,
    warmth: entry.warmth ?? 1,
    glow: entry.glow ?? 0,
    topRgb: rgb(entry.top),
    sideRgb: rgb(entry.side),
    bottomRgb: rgb(entry.bottom),
    petRgb: rgb(entry.top),
  };
});

export const BY_ID = BLOCKS;
export const SPECIES = BLOCKS.filter((b) => b.id > 0 && b.pet !== null);
export const MAX_BLOCK_ID = BLOCKS.length - 1;

export const PLAYER = {
  width: 0.62,
  height: 1.78,
  eye: 1.62,
  walk: 4.7,
  sprint: 7.1,
  jump: 7.6,
  gravity: 23,
  reach: 6.4,
};

export const SKY = {
  dayTop: [0.36, 0.65, 0.86],
  dayBottom: [0.94, 0.86, 0.70],
  duskTop: [0.42, 0.34, 0.62],
  duskBottom: [1.0, 0.63, 0.42],
  nightTop: [0.035, 0.05, 0.13],
  nightBottom: [0.16, 0.17, 0.33],
  fogDay: [0.83, 0.88, 0.91],
  fogNight: [0.10, 0.12, 0.24],
};

// little helper shared by the HUD and particle code
export function cssColor(rgbArray) {
  const to = (v) => Math.round(Math.max(0, Math.min(1, v)) * 255);
  return `rgb(${to(rgbArray[0])},${to(rgbArray[1])},${to(rgbArray[2])})`;
}

export function mix(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}
