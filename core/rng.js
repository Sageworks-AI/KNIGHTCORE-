/* The only source of chance in the engine. The same seed always gives the same numbers. */

export const STEP = 0x6D2B79F5;

/** One number from 0 up to 1 out of a counter. Move the counter on by STEP before each call. */
export function mix(s) {
  let t = Math.imul(s ^ s >>> 15, s | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

/** A stream of numbers from a seed. */
export function mkRng(seed) {
  let s = (seed ^ 0xdeadbeef) >>> 0;
  return () => mix(s += STEP);
}

/** A number between a and b. */
export const between = (rng, a, b) => a + rng() * (b - a);
