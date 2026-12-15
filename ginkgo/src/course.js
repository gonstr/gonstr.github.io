// Original molds. Ratings are speed, glide, turn and fade.
export const bag = [
  ['Moss', 'Putter', 2, 3, 0, 1, '#f4edcb'],
  ['Flint', 'Approach', 4, 3, 0, 3, '#ffa46d'],
  ['Willow', 'Midrange', 5, 6, -3, 1, '#8fd8a2'],
  ['Grove', 'Midrange', 5, 5, 0, 1, '#72cfec'],
  ['Cairn', 'Midrange', 5, 4, 0, 3, '#b6a4ed'],
  ['Swift', 'Fairway', 7, 6, -3, 1, '#ffc55d'],
  ['Lynx', 'Fairway', 8, 5, -1, 2, '#ff7659'],
  ['Kite', 'Fairway', 9, 4, 0, 4, '#5ad8bf'],
  ['Aurora', 'Distance', 11, 6, -3, 2, '#e786bf'],
  ['Ridge', 'Distance', 12, 5, -1, 3, '#dfdb74'],
  ['Summit', 'Distance', 13, 4, 0, 4, '#639af4'],
].map(([name, type, speed, glide, turn, fade, color]) => ({ name, type, speed, glide, turn, fade, color }));
export const defaults = { style: 'RHBH', disc: 6, lean: 0, aim: 0, pitch: 5, power: 90 };
export const stanceHeight = (h, lie) => ground(h, lie.x, lie.z) + (lie.x === 0 && lie.z === 0 ? 0.06 : 0);
export const tee = { x: 0, z: 0 };
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export function randomStream(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// The same contours drive the map, the terrain mesh and the flight model.
function contour(samples, progress) {
  const u = clamp(progress, 0, 1) * (samples.length - 1);
  const i = Math.floor(u),
    t = u - i;
  const x = (k) => samples[clamp(k, 0, samples.length - 1)];
  return (
    x(i) +
    (x(i + 1) - x(i)) * t * t * (3 - 2 * t) +
    0.5 * t * (1 - t) * ((1 - t) * (x(i + 1) - x(i - 1)) - t * (x(i + 2) - x(i)))
  );
}
export function center(h, z) {
  return contour(h.line, z / h.z);
}
export function width(h, z) {
  return h.width + 2 * Math.cos(z * 0.081 + h.id) + 3 * Math.cos(z * 0.035);
}
export function ground(h, x, z) {
  const edge = Math.max(0, Math.abs(x - center(h, z)) - width(h, z) + 2);
  // Keep a level tee and a landing shelf around the basket. The elevation
  // samples describe the fairway itself, independent of its left/right bends.
  const height = contour(h.elevation, (z - 4) / (h.z - 14));
  const ripple = 0.45 * Math.sin(x * 0.096 + z * 0.054) + 0.32 * Math.sin(z * 0.095 + h.id);
  const bank =
    Math.min(edge * 0.185, 14) * (0.66 + 0.54 * Math.sin(z * 0.078 + x * 0.07) + 0.48 * Math.cos(x * 0.14));
  return (
    height +
    (bank + ripple) *
      clamp((Math.hypot(x, z) - 4) / 12, 0, 1) *
      clamp((Math.hypot(x - h.x, z - h.z) - 6) / 10, 0, 1)
  );
}
function course(id, name, par, z, line, elevation, size = 12) {
  const h = {
    id,
    width: size,
    theme: id % 3,
    name,
    par,
    z,
    line,
    elevation,
    x: line.at(-1),
    trees: [],
    branches: [],
    length: 0,
  };
  const rand = randomStream(2317 + id * 138);
  for (let i = 1; i <= z; i++) h.length += Math.hypot(1, center(h, i) - center(h, i - 1));
  // Large spreading trees in small groves leave windows onto the valley.
  function oak(x, z, height) {
    const radius = height * (0.046 + rand() * 0.037);
    const base = ground(h, x, z);
    const tree = { x, z, height, radius, base, broad: true, crown: height * 0.44 };
    h.trees.push(tree);
    for (let n = 0; n < 5; n++) {
      const angle = x + n * 2.4;
      const reach = tree.crown * (0.42 + rand() * 0.35);
      h.branches.push({
        x,
        y: base + height * (0.28 + 0.044 * n),
        z,
        dx: Math.cos(angle) * reach,
        dy: height * (0.29 + rand() * 0.1),
        dz: Math.sin(angle) * reach,
        radius: radius * 0.36,
      });
    }
  }
  // Frame narrow tees with close trunks and leave the downhill overlooks open.
  const spread = size * 0.75;
  const left = 7 + ((id * 5) % 13);
  const right = 11 + ((id * 7) % 15);
  oak(Math.min(0, center(h, left)) - spread, left, 9 + (id % 3));
  oak(Math.max(0, center(h, right)) + spread + 1, right, 8 + (id % 4));
  for (let i = 0; i < 420; i++) {
    const z = rand() * (h.z + 108) - 39;
    const sign = rand() < 0.5 ? -1 : 1;
    const offset = width(h, z) + rand() ** 1.45 * 85;
    const x = center(h, z) + sign * offset;
    if (Math.abs(x) < 14 && z < 14) continue;
    if (h.trees.some((t) => Math.hypot(x - t.x, z - t.z) < 5.6)) continue;
    oak(x, z, 5.8 + rand() * 6.2);
  }
  return h;
}
export const holes = [
  // Horizontal offsets and heights in metres, sampled evenly along each hole.
  course(0, 'Juniper Run', 3, 82, [0, 0], [0, -1, -4, -5], 11),
  course(1, 'Birch Ridge', 4, 164, [0, 1, -9, -41, -54], [0, 3, 10, 10, 15], 13),
  course(2, 'The Overlook', 3, 109, [0, 3, 16, 35, 40], [0, -7, -17, -22], 17),
  course(3, 'Twin Pines', 4, 184, [0, 0], [0, -6, -11, -5, 3], 10),
  course(4, 'Serpentine Pass', 5, 257, [0, 6, 38, 42, 8, -19, -13], [0, 6, 8, 1, -8, -6, -3], 14),
  course(5, 'Granite Steps', 3, 63, [0, -2, -15, -19], [0, 3, 7, 9], 10),
  course(6, 'Sunset Descent', 4, 193, [0, -2, -37, -56, -41], [0, -12, -18, -19, -27], 16),
  course(7, 'Hidden Shelf', 3, 79, [0, 9, 26, 25], [0, 4, 3, -3, -5], 11),
  course(8, 'Homeward', 5, 271, [0, -9, -42, -36, 0, 27, 26], [0, -6, -14, -12, -2, 6, 9], 13),
];
function drivePitch(h, lie) {
  // Aim for the next landing area, accounting for intervening crests.
  const goal = landingArea(h, lie);
  const run = Math.max(1, distance(lie, goal));
  const base = ground(h, lie.x, lie.z);
  let grade = (ground(h, goal.x, goal.z) - base) / run;
  for (const t of [0.33, 0.66]) {
    const y = ground(h, lie.x + (goal.x - lie.x) * t, lie.z + (goal.z - lie.z) * t);
    grade = Math.max(grade, (y - base - 1.4) / (run * t));
  }
  return clamp(5 + Math.round((Math.atan(grade) * 180) / Math.PI), -10, 24);
}
function landingArea(h, lie) {
  const z = Math.min(h.z, lie.z + 69);
  const outside = Math.abs(lie.x - center(h, lie.z)) > width(h, lie.z) - 2;
  const ahead = Math.min(h.z, lie.z + 24);
  if (distance(lie, h) < 48 || lie.z >= h.z) return h;
  return outside ? { x: center(h, ahead), z: ahead } : { x: center(h, z), z };
}
export function lineUp(h, lie) {
  const goal = landingArea(h, lie);
  return (Math.atan2(goal.x - lie.x, goal.z - lie.z) * 180) / Math.PI;
}
export function putting(h, lie) {
  return distance(h, lie) <= 18;
}
export function powerTarget(h, lie) {
  return putting(h, lie)
    ? clamp(Math.round(distance(h, lie) / 0.28), 9, 82)
    : clamp(
        Math.round(distance(h, lie) / 1.11 + 2 * Math.max(0, ground(h, h.x, h.z) - ground(h, lie.x, lie.z))),
        18,
        90,
      );
}
export function stance(hole, lie, old = defaults) {
  const putt = putting(hole, lie);
  const d = distance(hole, lie);
  const rise = ground(hole, hole.x, hole.z) - ground(hole, lie.x, lie.z);
  return {
    ...defaults,
    style: putt ? 'PUTT' : old.style === 'PUTT' ? 'RHBH' : old.style,
    disc: putt ? 0 : old.disc,
    aim: lineUp(hole, lie),
    pitch: putt
      ? clamp((Math.atan2(rise + 0.53, Math.max(1, d)) * 180) / Math.PI, -14, 20)
      : drivePitch(hole, lie),
    power: powerTarget(hole, lie),
  };
}

// The guide integrates the same aerodynamic acceleration as the live disc in
// free air. Only the physics world resolves contact with the scenery.
export const DT = 1 / 120;
export function launch(h, s, lie) {
  const mold = bag[s.disc],
    putt = s.style === 'PUTT';
  const yaw = (s.aim * Math.PI) / 180,
    pitch = (s.pitch * Math.PI) / 180;
  const rate = s.power / 100;
  const speed = putt ? 4 + rate * 18 : 4 + rate * (20 + mold.speed * 0.62);
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  return {
    mold,
    putt,
    dx,
    dz,
    speed,
    spin: s.style === 'RHFH' ? -1 : 1,
    lean: putt ? 0 : s.lean,
    start: { x: lie.x, y: stanceHeight(h, lie) + 1.36, z: lie.z },
    velocity: {
      x: dx * speed * Math.cos(pitch),
      z: dz * speed * Math.cos(pitch),
      y: speed * Math.sin(pitch),
    },
    puttDrop: 1.57 * (speed / Math.max(2.52, 0.28 * s.power)) ** 2,
  };
}
export function air(f, v, t) {
  if (f.putt) return { x: 0, y: 9.81 - f.puttDrop, z: 0, bank: 0 };
  const { speed, glide, turn, fade } = f.mold;
  const horizontal = Math.hypot(v.x, v.z);
  const ratio = horizontal / (11 + speed * 1.16);
  const fast = clamp((ratio - 0.62) * 1.5, 0, 1);
  const slow = clamp((0.89 - ratio) * 2.6, 0, 1);
  const bank = clamp(
    f.lean + f.spin * ((-turn * 8 * fast - fade * 12 * slow) * Math.min(1, t * 1.5)),
    -69,
    69,
  );
  const side = 9.4 * Math.sin((bank * Math.PI) / 180);
  const drag = 0.0065 * horizontal;
  const lift = clamp(
    8.7 +
      (glide - 4) * 0.24 +
      (horizontal - 19) * 0.107 -
      t * 0.19 -
      0.55 * (1 - fast) -
      Math.abs(bank) * 0.012,
    0,
    9.71,
  );
  return { x: side * f.dz - v.x * drag, y: lift - v.y * 0.19, z: -side * f.dx - v.z * drag, bank };
}
export function simulate(h, s, lie = tee) {
  const f = launch(h, s, lie),
    v = { ...f.velocity },
    p = { ...f.start };
  const points = [];
  for (let i = 0; i < 1200; i++) {
    const a = air(f, v, i * DT);
    const end =
      p.y <= ground(h, p.x, p.z) + 0.02 ||
      (distance(p, h) < 0.42 && Math.abs(p.y - ground(h, h.x, h.z) - 1.16) < 0.55);
    if (i % 2 === 0 || end) points.push({ ...p, bank: a.bank });
    if (end) break;
    v.x += a.x * DT;
    v.y += (a.y - 9.81) * DT;
    v.z += a.z * DT;
    p.x += v.x * DT;
    p.y += v.y * DT;
    p.z += v.z * DT;
  }
  return { points, travel: distance(lie, p) };
}
