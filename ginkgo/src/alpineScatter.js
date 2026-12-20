import { center, width, ground, randomStream } from './course';

const lerp = (a, b, t) => (1 - t) * a + t * b;
export function noise(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z);
  const hash = (i, j) => {
    const k = Math.sin(i * 127.1 + j * 311.7) * 43758.545;
    return k - Math.floor(k);
  };
  const s = (t) => t * t * (3 - 2 * t);
  return lerp(
    lerp(hash(a, b), hash(a + 1, b), s(x - a)),
    lerp(hash(a, b + 1), hash(a + 1, b + 1), s(x - a)),
    s(z - b)
  );
}

// Freeze the original start of each scatter sequence so moving a tree never
// reshuffles boulders. Grass and flowers only need collecting when rendering.
const seeds = [
  711964467, 775438882, 942946245, 723583245, 2081245106, 1613516420, 489811410, 1883042645, 1071354504,
];
export function alpineScatter(h, grass, blooms) {
  const rand = randomStream(seeds[h.id]);
  const clearing = (x, z) => h.id === 8 && Math.hypot(x - h.x - 12, z - h.z - 9.5) < 4.8;
  const stones = [];
  for (let i = 0; i < 24000; i++) {
    const z = rand() * (h.z + 42) - 17;
    const off = (rand() - 0.5) * 43;
    const x = center(h, z) + off;
    const margin = Math.abs(off) - width(h, z);
    if (margin < -5 + noise(x / 4, z / 4) * 3) continue;
    const y = grass ? ground(h, x, z) : 0;
    const item = { x, y, z };
    if (margin > 1 && rand() < 0.028) stones.push(item);
    else if (rand() < 0.052) blooms?.push(item);
    if (clearing(x, z)) item.short = true;
    grass?.push(item);
  }
  // Thin the fairway without changing flower locations or the seed for rocks.
  for (let i = 0; i < 26000; i++) {
    const z = (i < 7400 ? rand() * 25 : rand() * (h.z + 18)) - 6;
    const off = (rand() - 0.5) * 27;
    const x = center(h, z) + off;
    if (Math.abs(x) < 1.27 && z < 1.2 && z > -3.4) continue;
    const item = { x, y: grass ? ground(h, x, z) : 0, z, short: true };
    if (i % 2 === 0 || z > h.z) grass?.push(item);
    if (rand() < 0.027 && Math.abs(off) > 2) blooms?.push(item);
  }
  return stones
    .filter((s) => !clearing(s.x, s.z))
    .map(({ x, z }) => {
      const r = 0.24 + rand() * 1.25;
      rand(); // Original colour draw
      return { x, z, r, y: ground(h, x, z) - 0.1 };
    });
}
