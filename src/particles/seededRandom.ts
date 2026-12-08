export type Random = () => number;

export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(
  random: Random,
  min: number,
  max: number,
): number {
  return min + (max - min) * random();
}

export function randomGaussian(random: Random): number {
  let u = 0;
  let v = 0;

  while (u === 0) {
    u = random();
  }

  while (v === 0) {
    v = random();
  }

  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function randomItem<T>(
  random: Random,
  items: readonly T[],
): T {
  return items[Math.floor(random() * items.length) % items.length];
}
