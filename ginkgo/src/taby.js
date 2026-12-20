import { neighbourhood, clearLots } from './erikslund';
import { center, contour, clamp, ground, randomStream, width } from './course';

// Sign distances follow the dashed throwing line. Map anchors are pixel estimates
// on the 1296 × 887 north-up overview. Positive offsets are right from the tee.
// Each gate is [distance downrange, left/right offset from centre, trunk radius].
const layouts = [
  {
    n: '1',
    name: 'Erikslund',
    length: 59,
    map: [351, 315, 323, 386],
    line: [0, 0, -1, -6, -16],
    widths: [3, 3.4, 4, 4.5, 5],
    gates: [
      [8, -2.4, 0.18],
      [11, 3, 0.24],
      [23, -3, 0.26],
      [31, 3.2, 0.22],
      [43, -3.3, 0.19],
      [50, 3, 0.2],
    ],
    slabs: [
      [0, 12, 2, 4],
      [0, 49, 4, 6],
    ],
    rocks: [
      [1.7, 8, 0.58],
      [-0.6, 46, 0.68],
      [2.6, 48, 0.42],
    ],
  },
  {
    n: '2',
    name: 'Hällarna',
    length: 56,
    map: [309, 440, 241, 407],
    line: [0, 0, 2, 8, 17],
    widths: [3, 3, 4, 4, 6],
    gates: [
      [9, 2.7, 0.24],
      [16, -2.8, 0.19],
      [23, 3, 0.24],
      [34, -3, 0.21],
      [42, 3, 0.2],
    ],
    slabs: [
      [0, 18, 3.6, 13],
      [0, 32, 4, 9],
    ],
    rocks: [
      [-1, 7, 0.42],
      [1.8, 10, 0.49],
      [-2, 19, 0.51],
    ],
  },
  {
    n: '3',
    name: 'Bergryggen',
    length: 85,
    map: [212, 410, 192, 527],
    line: [0, 0, -1, -5, -14],
    widths: [10, 9, 6, 4, 5],
    gates: [
      [14, -5.2, 0.2],
      [22, 4.6, 0.19],
      [40, 4.5, 0.23],
      [54, -3.8, 0.19],
      [65, 3.4, 0.23],
      [73, -3, 0.23],
    ],
    slabs: [
      [0, 14, 6, 19],
      [0, 38, 4, 15],
      [-3, 54, 3, 9],
    ],
  },
  {
    n: '4',
    name: 'Tallgången',
    length: 63,
    map: [217, 517, 293, 561],
    line: [0, 0, 0, 0],
    widths: [3.6, 3, 2.9, 4],
    gates: [
      [10, -2.5, 0.23],
      [11, 2.45, 0.23],
      [15, 3.1, 0.19],
      [25, -2.7, 0.19],
      [31, 2.5, 0.22],
      [46, -2.45, 0.24],
      [49, 2.6, 0.19],
    ],
    slabs: [[1, 31, 3, 6]],
    rocks: [
      [-2, 14, 0.5],
      [2, 16, 0.39],
      [2, 31, 1.1],
      [-2.3, 35, 0.7],
    ],
  },
  {
    n: '5',
    name: 'Stigen',
    length: 58,
    map: [318, 518, 340, 598],
    line: [0, 0, 0.6, 1],
    widths: [3.4, 2.6, 3.1, 4],
    path: [-7, -8, -10],
    gates: [
      [8, -2.25, 0.2],
      [10, 2.6, 0.24],
      [16, 2.25, 0.18],
      [22, -2.3, 0.2],
      [34, 2.4, 0.19],
      [40, -2.6, 0.22],
      [51, 2.9, 0.23],
    ],
    slabs: [
      [0, 7, 4, 7],
      [0, 19, 3, 9],
      [0, 36, 4, 7],
    ],
    rocks: [
      [3.5, 8, 1.1],
      [-2, 16, 0.58],
    ],
  },
  {
    n: '6',
    name: 'Blockbranten',
    length: 54,
    map: [375, 694, 413, 647],
    line: [0, 0.3, 1.5, 4, 10],
    widths: [4, 3, 3.1, 4, 5],
    path: [-4, -6, -13],
    gates: [
      [8, 3, 0.24],
      [18, -2.5, 0.3],
      [18.5, 2.8, 0.23],
      [33, 3.1, 0.21],
      [43, -2.6, 0.22],
    ],
    slabs: [[2, 28, 4, 10]],
    rocks: [
      [4, 14, 1.65],
      [3, 22, 2.3],
      [4.8, 24, 1.75],
      [3.8, 27, 1.4],
      [-2, 30, 0.6],
    ],
  },
  {
    n: '7',
    name: 'Sänkan',
    length: 83,
    map: [419, 671, 479, 580],
    line: [0, 0.6, 0, -6, -20],
    widths: [3.8, 4.1, 3.2, 4, 6],
    gates: [
      [10, -3, 0.27],
      [14, 3, 0.25],
      [18, -1.7, 0.16],
      [26, 3.1, 0.23],
      [36, -2.85, 0.18],
      [45, 3, 0.23],
      [54, 3.7, 0.2],
      [65, -3, 0.19],
    ],
    slabs: [
      [0, 5, 4, 5],
      [-3, 24, 4, 6],
    ],
    rocks: [
      [2.6, 8, 1.37],
      [-3.1, 11, 0.97],
      [0.2, 15, 0.7],
      [2.9, 20, 1.1],
    ],
  },
  {
    n: '8B',
    name: 'Toppen',
    length: 105,
    par: 4,
    map: [435, 525, 542, 486],
    line: [0, 0, 2, 9, 26, 47, 68],
    widths: [3.6, 3.2, 4.5, 12, 24, 32, 32],
    path: [-6, -7, -20, -50],
    gates: [
      [9, 2.65, 0.2],
      [13, -3, 0.19],
      [20, 3, 0.27],
      [27, -3.3, 0.23],
      [33, 4, 0.25],
    ],
  },
  {
    n: '9',
    name: 'Ön',
    length: 75,
    map: [570, 480, 675, 483],
    line: [0, 0],
    widths: [30, 36, 27, 13],
    island: true,
    gates: [],
  },
  {
    n: '10',
    name: 'Flyttblocket',
    length: 83,
    map: [772, 484, 856, 555],
    line: [0, 0.3, 0, -3, -16],
    widths: [3.6, 3, 3.1, 4, 5],
    path: [18, 16, 24],
    gates: [
      [9, 2.6, 0.18],
      [14, -2.8, 0.24],
      [23, 2.5, 0.22],
      [35, -2.7, 0.25],
      [43, 2.6, 0.2],
      [54, -3, 0.24],
      [64, 3.2, 0.23],
    ],
    rocks: [
      [-4, 76, 3.8],
      [-5, 73, 2.2],
    ],
  },
  {
    n: '11',
    name: 'Bäcken',
    length: 65,
    map: [873, 587, 968, 570],
    line: [0, 0, 0.3, 0.4],
    widths: [3.7, 2.9, 3, 4],
    path: [5, 10, 10],
    creek: [0, 74],
    gates: [
      [11, 2.6, 0.25],
      [17, -2.4, 0.18],
      [26, 2.5, 0.21],
      [36, -2.45, 0.19],
      [48, 2.4, 0.22],
      [53, -2.8, 0.21],
    ],
  },
  {
    n: '12',
    name: 'Granarna',
    length: 85,
    map: [952, 648, 1062, 584],
    line: [0, -1, -5, -12, -23],
    widths: [3.6, 3, 3.4, 4.5, 5],
    path: [-20, -14, -20],
    creek: [0.54, 25],
    gates: [
      [10, -2.5, 0.2],
      [16, 2.6, 0.19],
      [24, -2.45, 0.2],
      [29, 2.8, 0.23],
      [39, -3, 0.2],
      [51, 3.2, 0.23],
      [64, -3, 0.24],
    ],
  },
  {
    n: '13',
    name: 'Skogsbryn',
    length: 76,
    map: [942, 535, 901, 442],
    line: [0, 0, -2.5, -9, -23],
    widths: [3.8, 3.1, 3.6, 4, 5.5],
    creek: [-5, 57],
    gates: [
      [10, 2.8, 0.23],
      [16, -2.6, 0.21],
      [22, 2.4, 0.23],
      [34, -3, 0.2],
      [39, 3, 0.22],
      [47, 3, 0.2],
      [56, -3, 0.25],
    ],
  },
  {
    n: '14',
    name: 'Ängen',
    length: 141,
    par: 4,
    map: [1000, 417, 952, 247],
    line: [0, 0, 1, 5, 15, 30, 53],
    widths: [6, 16, 20, 18, 13, 8, 6],
    gates: [
      [9, -4, 0.22],
      [13, 5, 0.21],
      [75, 11, 0.33],
      [84, 10, 0.28],
      [95, 7, 0.2],
      [111, 5, 0.26],
      [119, -4, 0.21],
    ],
  },
  {
    n: '15',
    name: 'Dungen',
    length: 137,
    par: 4,
    map: [930, 218, 925, 392],
    line: [0, 7, 8, 0, -22, -41, -54],
    widths: [6, 19, 20, 15, 16, 18, 12],
    gates: [
      [8, -6.5, 0.21],
      [12, 5.6, 0.27],
      [55, 12, 0.33],
      [61, 10, 0.29],
      [68, 8, 0.36],
      [77, 13, 0.24],
    ],
  },
  {
    n: '16',
    name: 'Nålsögat',
    length: 95,
    map: [900, 417, 776, 392],
    line: [0, 0, 0, -1, -2],
    widths: [3.5, 2.9, 3, 3.2, 4.5],
    gates: [
      [11, -2.7, 0.21],
      [14, 2.55, 0.24],
      [23, -2.5, 0.22],
      [32, 2.5, 0.21],
      [46, -2.6, 0.2],
      [52, 2.6, 0.19],
      [62, -2.8, 0.2],
      [73, 2.8, 0.23],
      [84, -3, 0.19],
    ],
  },
  {
    n: '17',
    name: 'Pulkabacken',
    length: 158,
    par: 4,
    map: [683, 331, 537, 460],
    line: [0, 1, 0, -7, -26, -50, -77],
    widths: [6, 16, 20, 24, 26, 23, 13],
    path: [9, 16, 19, 22],
    gates: [
      [11, -4, 0.25],
      [17, -6, 0.26],
      [42, 13, 0.29],
      [105, -17, 0.24],
    ],
  },
  {
    n: '18',
    name: 'Tillbaka',
    length: 50,
    map: [456, 397, 419, 342],
    line: [0, 0, 1, 4, 11],
    widths: [3.5, 3, 3.6, 4, 5],
    gates: [
      [8, -2.5, 0.23],
      [13, 2.6, 0.22],
      [19, -2.3, 0.2],
      [25, 3, 0.24],
      [34, -2.9, 0.18],
      [41, 3, 0.2],
    ],
    slabs: [[2, 15, 3, 6]],
  },
  {
    n: '8A',
    name: 'Kullen',
    length: 74,
    line: [0, 0, 1, 4, 10],
    widths: [3.6, 3.2, 5, 10, 13],
  },
];

// Rotate local metres into the 1 m grid. Anchor the midpoint, preserving true
// scale across slopes even where markers on the overview obscure the targets.
function terrain(h, grid, frame = h) {
  const [a, b, c, d] = frame.map;
  const col = 53.24 + (0.71324 * (a + c)) / 2 + (0.03267 * (b + d)) / 2;
  const row = 80.29 - (0.03274 * (a + c)) / 2 + (0.7132 * (b + d)) / 2;
  const heading = Math.atan2(c - a, b - d) - 0.04585 - Math.atan2(frame.x, frame.z);
  const cos = Math.cos(heading),
    sin = Math.sin(heading);
  h.frame = { col, row, heading, x: frame.x, z: frame.z, map: frame.map };
  function height(x, z) {
    return gridHeight(grid, col + cos * (x - frame.x / 2) + sin * (z - frame.z / 2),
      row + sin * (x - frame.x / 2) - cos * (z - frame.z / 2));
  }
  const base = height(0, 0),
    end = height(h.x, h.z) - base;
  h.elevation = [0, Math.round(end) || 0];
  h.height = (x, z) => {
    const tee = clamp(Math.max(Math.abs(x) - 2, Math.abs(z + 1) - 3) / 2, 0, 1);
    const pin = clamp((Math.hypot(x - h.x, z - h.z) - 1.3) / 2, 0, 1);
    return (height(x, z) - base) * tee * pin + end * (1 - pin);
  };
  neighbourhood(h, frame, heading);
}

export function gridHeight(grid, east, south) {
  const u = clamp(east, 0, 998.99), v = clamp(south, 0, 698.99);
  const i = Math.floor(u), j = Math.floor(v), k = j * 1000 + i;
  const a = grid[k] + (grid[k + 1] - grid[k]) * (u - i);
  const b = grid[k + 1000] + (grid[k + 1001] - grid[k + 1000]) * (u - i);
  return (a + (b - a) * (v - j)) * 0.01;
}

export function meadow(h, z) {
  if (h.n === '9') return true;
  if (h.n.startsWith('8')) return z > 31;
  return ['14', '15', '17'].includes(h.n) && z > -3;
}
export function surface(h, x, z) {
  if (h.bedrock?.(x, z)) return 'rock';
  const offset = x - center(h, z);
  if (h.creek && Math.abs(z - h.creek[0] * x - h.creek[1]) / Math.hypot(1, h.creek[0]) < 0.85) return 'creek';
  if (h.district.road(x, z) || h.district.inYard(x, z)) return 'path';
  if (h.district.fields.some((field) => field.edge(x, z) < 0)) return 'grass';
  for (const [dx, depth, rx, rz] of h.slabs || []) {
    if (
      ((offset - dx) / rx) ** 2 + ((z - depth) / rz) ** 2 <
      1 + 0.18 * Math.sin(x * 1.4 + z * 0.9) + 0.09 * Math.cos(z * 2.5)
    )
      return 'rock';
  }
  if (h.n.startsWith('8') && z > 31 && x > -6 && x < 116) return 'grass';
  return meadow(h, z) && Math.abs(offset) < width(h, z) + 3 ? 'grass' : 'soil';
}

function forest(h) {
  const rand = randomStream(9851 + h.id * 1531);
  const plant = (x, z, radius, gate = false) => {
    const base = ground(h, x, z);
    const type = rand();
    const ridge = h.n === '3' || h.n === '7';
    const species =
      ridge && type < 0.85
        ? 'pine'
        : type < 0.13
          ? 'birch'
          : type < (Number(h.n) >= 10 ? 0.64 : 0.39)
            ? 'spruce'
            : 'pine';
    const height = species === 'birch' ? 10 + rand() * 7 : 13 + rand() * 10;
    const crown = 1.65 + rand() * 1.55;
    // Only limb up conifers whose crowns reach into the throwing lane.
    // Use the ground under the line so downhill trees don't hide the view.
    const axis = center(h, z);
    const overhang = gate || (z > -6 && z < h.z + 6 && Math.abs(x - axis) < width(h, z) + crown * 1.25);
    const clearance = overhang && species !== 'birch' ? clamp(5.4 + ground(h, axis, z) - base, 4.8, 7) : 0;
    // Spruce foliage starts at 20% of tree height, in 7% increments.
    // Allow for drooping needle tips below the centre of the lowest tier.
    const firstTier =
      species === 'spruce' && clearance
        ? clamp(Math.ceil(((clearance + 0.85) / height - 0.2) / 0.07), 0, 6)
        : 0;
    const canopyBase =
      species === 'spruce'
        ? firstTier
          ? height * (0.2 + firstTier * 0.07) - 0.85
          : height * 0.24
        : height * 0.53;
    h.trees.push({ x, z, radius, base, height, crown, species, gate, firstTier, canopyBase });
    if (Math.abs(x - center(h, z)) > width(h, z) + 7) return;
    for (let i = 0; i < 5; i++) {
      const a = x + i * 2.4,
        reach = crown * (0.5 + rand() * 0.46);
      const start = species === 'pine' ? 0.42 : species === 'birch' ? 0.32 : 0.17;
      // Draw reach first so pruning never changes the seeded tree positions.
      const dy = height * (species === 'spruce' ? -0.04 : 0.1);
      const rise = height * (start + i * 0.07);
      if (rise + Math.min(0, dy) < clearance) continue;
      h.branches.push({
        x,
        y: base + rise,
        z,
        dx: Math.sin(a) * reach,
        dy,
        dz: Math.cos(a) * reach,
        radius: radius * 0.32,
      });
    }
  };
  for (const [z, off, r] of h.gates) plant(center(h, z) + off, z, r, true);
  const boulder = (x, z, r) => h.stones.push({ x, z, y: ground(h, x, z) - 0.1, r });
  for (const [off, z, r] of h.rocks || []) boulder(center(h, z) + off, z, r);
  for (let i = 0; i < 1600; i++) {
    const z = rand() * (h.z + 76) - 24,
      side = rand() < 0.5 ? -1 : 1;
    const gap = width(h, z);
    // The greens open onto other fairways, except for the deep woods.
    if (h.n === '3' && z < 32 && rand() < 0.62) continue;
    const off = side * (gap + rand() ** 1.45 * 58),
      x = center(h, z) + off;
    if (h.n === '8B' && z > 30 && z < 95 && x > -6 && x < 75) continue;
    if (h.n === '14' && z > 53 && z < 109 && side === 1 && off < 32) {
      // Second tunnel to the right of the central copse on the tee sign.
      if (Math.abs(x - (z - 47) * 0.76) < 4.2) continue;
    }
    if ((z < 4 && Math.abs(x) < 6) || Math.hypot(x - h.x, z - h.z) < 5) continue;
    if (h.pathX && Math.abs(x - h.pathX(z)) < 2) continue;
    if (h.trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 10)) continue;
    if (h.stones.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < (t.r + 1) ** 2)) continue;
    plant(x, z, 0.12 + rand() * 0.24);
    if (Math.abs(off) < gap + 13 && rand() < 0.48) {
      const bx = x + side * 0.95,
        bz = z + rand() * 2;
      if (rand() < 0.24 && !meadow(h, z)) boulder(bx, bz, 0.25 + rand() * 0.82);
      else h.brush.push({ x: bx, y: ground(h, bx, bz), z: bz, r: 0.34 + rand() * 0.73 });
    }
  }
  if (h.n === '8B') {
    const crest = (t) => t.z > 34 && t.x > -6 && t.x < 116;
    for (const key of ['trees', 'branches', 'brush', 'stones']) h[key] = h[key].filter((t) => !crest(t));

    // The trail bends right alongside the shared opening, past the 8A pin
    // at 73 m. Fill in between the existing trunks on its fairway side.
    const trailEdge = [
      [7, -3.2], [17, -2.55], [25, -2.05], [30, -1.65], [34, -2],
      [39, -1.15], [42, -1.4], [47, -0.55], [52, -0.1], [56, 0.8],
      [61, 1.35], [65, 2.6], [70, 3.1], [74, 4.55], [79, 4.85], [83, 6.05],
    ];
    for (const [z, x] of trailEdge) plant(x, z, 0.15 + rand() * 0.13);
  }
  // Close the far edge of the clearing. The hill holes look across open ground.
  if (!['8A', '8B', '17'].includes(h.n)) {
    for (let i = 0; i < 42; i++) {
      const z = h.z + 14 + rand() * 28,
        x = h.x + (rand() - 0.5) * width(h, h.z) * 2;
      if (!h.trees.some((t) => (x - t.x) ** 2 + (z - t.z) ** 2 < 9)) plant(x, z, 0.16 + rand() * 0.16);
    }
  }
}
// The room server needs basket coordinates and par without loading the terrain.
function fitLayout(h) {
  // Fit the interpolated centreline to the signed distance.
  h.x = h.line.at(-1);
  let low = 0,
    high = h.length;
  for (let j = 0; j < 15; j++) {
    h.layoutZ = (low + high) / 2;
    let length = 0;
    for (let k = 1; k <= 128; k++)
      length += Math.hypot(
        h.layoutZ / 128,
        center(h, (h.layoutZ * k) / 128) - center(h, (h.layoutZ * (k - 1)) / 128),
      );
    if (length < h.length) low = h.layoutZ;
    else high = h.layoutZ;
  }
  h.z = h.layoutZ;
}

export function tabyTargets(withLayout = false) {
  return layouts.slice(0, 18).map((spec) => {
    const h = { ...spec };
    fitLayout(h);
    return withLayout ? { ...h, par: h.par || 3 } : { x: h.x, z: h.z, par: h.par || 3 };
  });
}

export function buildTaby(grid) {
  if (grid.length !== 700000) throw new Error('Invalid Täby terrain');
  let eighth;
  return layouts.map((spec, i) => {
    const h = {
      ...spec,
      id: 100 + i,
      label: spec.name,
      name: 'Täby · ' + spec.name,
      theme: 2,
      par: spec.par || 3,
      trees: [],
      branches: [],
      stones: [],
      brush: [],
      width: spec.widths[0],
    };
    fitLayout(h);
    if (h.path) h.pathX = (z) => center(h, z) + contour(h.path, z / h.z);
    // Both eighth baskets are played through the same stand of trees.
    if (h.n === '8A') {
      terrain(h, grid, eighth);
      for (const key of ['trees', 'branches', 'stones', 'brush']) h[key] = eighth[key];
      h.gates = eighth.gates;
      h.pathX = eighth.pathX;
    } else {
      terrain(h, grid);
      forest(h);
      clearLots(h);
      if (h.n === '8B') {
        const ninth = layouts.find((layout) => layout.n === '9');
        const [x9, z9] = h.district.local(...ninth.map.slice(0, 2));
        const [pinX, pinZ] = h.district.local(...ninth.map.slice(2));
        h.nextTee = {
          x: x9,
          z: z9,
          y: h.height(x9, z9) + 0.12,
          yaw: -Math.atan2(pinX - x9, pinZ - z9),
        };
        // The shared green opens to the skyline, with one old pine between pins.
        const x = 55,
          z = h.z + 9;
        h.trees.push({
          x,
          z,
          base: ground(h, x, z),
          radius: 0.39,
          height: 12,
          crown: 4.8,
          species: 'pine',
          firstTier: 0,
          canopyBase: 5.9,
        });
      }
      if (h.n === '8B') eighth = h;
    }
    h.keyTrees = h.trees.filter((tree) => tree.gate);
    return h;
  });
}
