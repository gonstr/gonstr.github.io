import map from './erikslund.json';
import { clamp, randomStream } from './course';

// Map coordinates match the course overview. Convert once per hole so roads,
// fields and buildings keep the same bearings as the elevation samples.
const scale = 0.714;
const pitches = [
  ['pitch', 463, 259, 150, 85, 7.5],
  ['pitch', 105, 656, 98, 54, 3],
];
const radii = { path: 0.87, track: 1.23, cycleway: 1.65, footway: 1.1, residential: 3, service: 2.2 };
const tile = (value) => Math.floor(value / 10);
const key = (i, j) => i + 128 * j;

export function neighbourhood(h, frame, heading) {
  const [a, b, c, d] = frame.map;
  const angle = heading + 0.04585;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  function local(u, v) {
    const east = (u - (a + c) / 2) * scale,
      south = (v - (b + d) / 2) * scale;
    return [frame.x / 2 + east * cos + south * sin, frame.z / 2 + east * sin - south * cos];
  }
  const nearby = (x, z, r) =>
    Math.abs(x - frame.x / 2) < 115 + Math.abs(frame.x) / 2 + r && z > -105 - r && z < frame.z + 105 + r;
  const lots = [];
  for (const [kind, u, v, w, d, degrees] of [...pitches, ...map.buildings]) {
    const [x, z] = local(u, v);
    if (!nearby(x, z, (w * scale) / 2)) continue;
    const yaw = angle - (degrees * Math.PI) / 180;
    const width = w * scale,
      depth = d * scale;
    const cs = Math.cos(yaw),
      sn = Math.sin(yaw);
    const y = h.height(x, z);
    const height = kind === 'house' ? 5.4 : kind === 'school' ? 6.6 : 10;
    lots.push({
      kind,
      variant: (u + v) % 4,
      x,
      z,
      y,
      width,
      depth,
      yaw,
      height,
      edge(px, pz) {
        const dx = px - x,
          dz = pz - z;
        return Math.max(Math.abs(dx * cs + dz * sn) - width / 2, Math.abs(dz * cs - dx * sn) - depth / 2);
      },
    });
  }
  const fields = lots.filter((l) => l.kind === 'pitch');
  const height = h.height;
  if (fields.length)
    h.height = (x, z) => {
      for (const field of fields) {
        const t = clamp((field.edge(x, z) - 1.6) / 4, 0, 1);
        if (t < 1) return field.y + (height(x, z) - field.y) * t;
      }
      return height(x, z);
    };

  // Index the trail network locally. Ground colouring and disc contact both
  // query it, including the rounded joins at forks.
  const tiles = new Map(),
    lamps = [];
  for (const [kind, ...coords] of map.paths) {
    let [x, z] = local(coords[0], coords[1]),
      nextLamp = 10;
    const radius = radii[kind];
    for (let i = 2; i < coords.length; i += 2) {
      const [x1, z1] = local(coords[i], coords[i + 1]);
      const dx = x1 - x,
        dz = z1 - z,
        length = Math.hypot(dx, dz);
      if (kind === 'cycleway') {
        while (nextLamp < length) {
          const lx = x + (dx * nextLamp - dz * 2.1) / length,
            lz = z + (dz * nextLamp + dx * 2.1) / length;
          if (nearby(lx, lz, 0) && Math.hypot(lx, lz) > 5 && Math.hypot(lx - h.x, lz - h.z) > 5)
            lamps.push({ x: lx, z: lz, y: h.height(lx, lz), yaw: Math.atan2(dz, dx) });
          nextLamp += 31;
        }
        nextLamp -= length;
      }
      if (length && nearby((x + x1) / 2, (z + z1) / 2, length / 2)) {
        const segment = { x, z, dx, dz, radius, length2: length * length, paved: radius >= 1.6 };
        const margin = radius + 3;
        for (let k = tile(Math.min(x, x1) - margin); k <= tile(Math.max(x, x1) + margin); k++)
          for (let j = tile(Math.min(z, z1) - margin); j <= tile(Math.max(z, z1) + margin); j++) {
            const id = key(k, j);
            if (!tiles.has(id)) tiles.set(id, []);
            tiles.get(id).push(segment);
          }
      }
      x = x1;
      z = z1;
    }
  }
  function road(x, z, extra = 0) {
    const segments = tiles.get(key(tile(x), tile(z)));
    if (!segments) return null;
    let trail = null;
    for (const s of segments) {
      const u = x - s.x,
        v = z - s.z;
      const t = clamp((u * s.dx + v * s.dz) / s.length2, 0, 1);
      if ((u - t * s.dx) ** 2 + (v - t * s.dz) ** 2 < (s.radius + extra) ** 2) {
        if (s.paved) return s;
        trail = s;
      }
    }
    return trail;
  }
  // Belts of trees around the recreation grounds beyond the playable woods.
  // Generate in map space, retaining the same trees when seen from another tee.
  const rand = randomStream(913);
  const backdrop = [];
  let beltIndex = 0;
  for (const [u, v, endX, endY] of [
    [383, 127, 565, 144],
    [399, 186, 509, 200],
    [561, 178, 575, 288],
    [163, 102, 150, 242],
    [180, 115, 309, 110],
    [206, 285, 152, 339],
    [274, 315, 366, 333],
    [383, 51, 493, 61],
    [34, 611, 42, 708],
    [66, 709, 153, 710],
    [778, 184, 849, 228],
    [984, 197, 1094, 247],
    [1002, 322, 1102, 292],
  ]) {
    const count = Math.ceil(Math.hypot(endX - u, endY - v) / 3);
    for (let i = 0; i < count; i++) {
      const [x, z] = local(
        u + ((endX - u) * i) / count + rand() * 14 - 7,
        v + ((endY - v) * i) / count + rand() * 14 - 7,
      );
      const height = 8 + rand() * 11;
      // Number before per-hole culling so all views refer to the same tree.
      const index = beltIndex++;
      if (
        Math.abs(x) > 185 ||
        Math.abs(z - frame.z / 2) > 200 ||
        road(x, z, 1) ||
        lots.some((l) => l.edge(x, z) < 3)
      )
        continue;
      backdrop.push({ index, x, z, height, y: h.height(x, z) });
    }
  }
  // Entrance courtyard facing the third green and play area by the sixth tee.
  const yards = [];
  for (const [u, v, radius] of [
    [213, 598, 10],
    [318, 689, 13],
  ]) {
    const [x, z] = local(u, v);
    if (nearby(x, z, radius)) yards.push({ x, z, yaw: angle, radius });
  }
  const inYard = (x, z) => yards.some((y) => (x - y.x) ** 2 + (z - y.z) ** 2 < y.radius ** 2);
  const [px, pz] = local(225, 222);
  const parking =
    Math.abs(px) < 169 && Math.abs(pz - h.z / 2) < 190 ? { x: px, z: pz, yaw: angle - 0.11 } : null;
  // The walk to the car also gives the sunset a fixed bearing across the course.
  const exitPath = [local(316, 295), local(290, 292)];
  // Follow the cycleway, then take the short cut behind the tennis hall.
  const walkBack =
    h.n === '18'
      ? [
          exitPath[0],
          local(300, 294),
          local(290, 293),
          local(271, 280),
          local(266, 274),
          local(264, 259),
          local(257, 247),
        ]
      : null;
  h.district = { local, lots, fields, lamps, road, backdrop, yards, inYard, exitPath, walkBack, parking };
}

export function clearLots(h) {
  const { lots, road, inYard } = h.district;
  // Leave windows through the forest fringe behind the tee / green.
  // The playable gates stay fixed and no fairway trees are removed.
  const views = { 2: [117], 3: [-36, 11], 6: [-107] }[h.n] || [];
  const sightlines = views.map((bearing) => {
    const a = (bearing * Math.PI) / 180;
    const sin = Math.sin(a),
      cos = Math.cos(a);
    return (x, z) => {
      if (h.n === '3') {
        x -= h.x;
        z -= h.z;
      }
      const along = x * sin + z * cos;
      return along > 0 && Math.abs(x * cos - z * sin) < 3.2 + along * 0.105;
    };
  });
  const keep = ({ x, z, gate }) =>
    gate || (!inYard(x, z) && !road(x, z, 0.68) && !lots.some((l) => l.edge(x, z) < 2.8));
  const fringe = (t) => t.gate || (keep(t) && !sightlines.some((test) => test(t.x, t.z)));
  h.trees = h.trees.filter(fringe);
  const trunks = new Set(h.trees.map((t) => t.x));
  h.branches = h.branches.filter((b) => trunks.has(b.x));
  h.stones = h.stones.filter(keep);
  h.brush = h.brush.filter(fringe);
}
