// Deterministic randomness: a small seeded number generator plus smooth value
// noise, so one seed always grows the same island, the same far islets and the
// same cloud shapes.

export function makeRng(seed) {
  let state = (seed >>> 0) || 0x9e3779b9;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function between(rng, low, high) {
  return low + (high - low) * rng();
}

export function choose(rng, list) {
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

function lattice(x, z, seed) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(z | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t) => t * t * (3 - 2 * t);

export function noise2(x, z, seed) {
  const gx = Math.floor(x);
  const gz = Math.floor(z);
  const fx = smooth(x - gx);
  const fz = smooth(z - gz);
  const a = lattice(gx, gz, seed);
  const b = lattice(gx + 1, gz, seed);
  const c = lattice(gx, gz + 1, seed);
  const d = lattice(gx + 1, gz + 1, seed);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

export function fbm2(x, z, seed, octaves = 4) {
  let sum = 0;
  let amplitude = 0.5;
  let norm = 0;
  let scale = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * scale, z * scale, seed + i * 7919) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    scale *= 2.03;
  }
  return sum / norm;
}
