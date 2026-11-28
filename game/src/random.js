// Seeded randomness: one small integer seed in, the same island and the same colour jitter out. No
// Math.random anywhere, so ?seed=7 always shows the same world.

/** Mulberry32: a tiny, fast, well-mixed 32-bit generator returning floats in [0, 1). */
export function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable pseudo-random float in [0, 1) for a lattice point, so hashing costs no state. */
export function hash2(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smoothstep: 0 below edge0, 1 above edge1, a smooth ramp between. */
export function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Value noise on a unit lattice, bilinearly smoothed: continuous, cheap, no texture needed. */
export function valueNoise(x, y, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = smoothstep(0, 1, x - x0);
  const fy = smoothstep(0, 1, y - y0);
  const a = hash2(x0, y0, seed);
  const b = hash2(x0 + 1, y0, seed);
  const c = hash2(x0, y0 + 1, seed);
  const d = hash2(x0 + 1, y0 + 1, seed);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return (top + (bottom - top) * fy) * 2 - 1;
}

/** Two octaves of value noise, returned in roughly [-1, 1]: broad hills with a little roughness. */
export function fbm(x, y, seed) {
  return valueNoise(x, y, seed) * 0.68 + valueNoise(x * 2.13 + 11.7, y * 2.13 + 5.3, seed ^ 0x9e37) * 0.32;
}
