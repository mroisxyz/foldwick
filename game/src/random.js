// A small seeded random number generator, so a run (and a staged screenshot) can be replayed
// exactly from its seed. mulberry32: 32 bits of state, one multiply-xor mix per draw.

/**
 * A deterministic random function from a seed: each call returns a float in [0, 1) and the
 * sequence is the same for the same seed on every machine.
 */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One integer in [0, max) from a random function. */
export function randomInt(random, max) {
  return Math.floor(random() * max);
}

/** One item of an array, chosen by a random function. */
export function randomPick(random, list) {
  return list[randomInt(random, list.length)];
}

/** Fisher-Yates shuffle of a copy of a list, in place, by a random function. */
export function shuffle(random, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = randomInt(random, i + 1);
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
