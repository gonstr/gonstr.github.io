import { isForehand, shotSpin, throwStyle } from './flightPath';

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
export function contour(samples, progress) {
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
  if (h.route) return h.route(z);
  return contour(h.line, z / h.layoutZ);
}
export function width(h, z) {
  if (h.widths) return contour(h.widths, z / h.z);
  // Widen the Willow landing area and the landing zones before Homeward's green.
  let extra = 0;
  if (h.id === 4) extra = 6 * clamp(1 - Math.abs(z - 108) / 48, 0, 1);
  if (h.id === 8) extra = 16 * clamp((h.z - z - 15) / 60, 0, 1);
  return h.width + extra + 2 * Math.cos(z * 0.081 + h.id) + 3 * Math.cos(z * 0.035);
}
export function ground(h, x, z) {
  if (h.editedGround) return h.editedGround(x, z);
  if (h.height) return h.height(x, z);
  const edge = Math.max(0, Math.abs(x - center(h, z)) - width(h, z) + 2);
  // Keep a level tee and a landing shelf around the basket. The elevation
  // samples describe the fairway itself, independent of its left/right bends.
  const height = contour(h.elevation, (z - 4) / (h.z - 14));
  // A wooded rise guards the inside of the second shot on Serpentine Pass.
  const ridge = h.id === 4 ? 12 * Math.max(0, 1 - (x / 26) ** 2 - ((z - 174) / 39) ** 2) ** 2 : 0;
  const ripple = 0.45 * Math.sin(x * 0.096 + z * 0.054) + 0.32 * Math.sin(z * 0.095 + h.id);
  const bank =
    Math.min(edge * 0.185, 14) * (0.66 + 0.54 * Math.sin(z * 0.078 + x * 0.07) + 0.48 * Math.cos(x * 0.14));
  return (
    height +
    ridge +
    (bank + ripple) *
      clamp((Math.hypot(x, z) - 4) / 12, 0, 1) *
      clamp((Math.hypot(x - h.x, z - h.z) - 6) / 10, 0, 1)
  );
}
// The basket can move along the fairway without shifting bends or trees.
function course(id, name, par, z, line, elevation, size = 12, layoutZ = z) {
  const h = {
    id,
    width: size,
    theme: id % 3,
    name,
    par,
    z,
    line,
    elevation,
    layoutZ,
    x: contour(line, z / layoutZ),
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
    const z = rand() * (h.layoutZ + 108) - 39;
    const sign = rand() < 0.5 ? -1 : 1;
    const offset = width(h, z) + rand() ** 1.45 * 85;
    const x = center(h, z) + sign * offset;
    if (Math.abs(x) < 14 && z < 14) continue;
    if (h.trees.some((t) => Math.hypot(x - t.x, z - t.z) < 5.6)) continue;
    oak(x, z, 5.8 + rand() * 6.2);
  }
  // Leave a lane to the right of this grove for Homeward's opening spike hyzer.
  if (id === 8) {
    oak(-10, 30, 10);
    oak(-5, 38, 14);
    oak(-15, 44, 12);
    oak(-7, 52, 11);
  }
  return h;
}
export const holes = [
  // Horizontal offsets and heights in metres, sampled evenly along each hole.
  course(0, 'Juniper Run', 3, 82, [0, 0], [0, -1, -4, -5], 11),
  course(1, 'Birch Ridge', 4, 290, [0, 3, 1, -14, -41, -56, -60], [0, 2, 4, 5, 9, 14, 19], 17),
  course(2, 'The Overlook', 3, 101, [0, 3, 16, 35, 40], [0, -7, -17, -22], 17, 109),
  course(3, 'Twin Pines', 4, 184, [0, 0], [0, -6, -11, -5, 3], 10),
  course(
    4,
    'Serpentine Pass',
    4,
    254,
    [0, 2, 9, 19, 28, 36, 36, 22, -6, -35],
    [0, 0, -1, -1, -1, -1, -2, -3, -4, -3],
    14,
    270,
  ),
  course(5, 'Granite Steps', 3, 87, [0, 0, -5, -16, -32], [0, 3, 7, 9], 13),
  course(6, 'Sunset Descent', 4, 184, [0, -2, -37, -56, -41], [0, -12, -18, -19, -27], 16, 193),
  course(7, 'Hidden Shelf', 3, 104, [0, 4, 15, 32, 40], [0, 4, 3, -3, -5], 14),
  course(
    8,
    'Homeward',
    5,
    406,
    [0, 9, 5, -17, -44, -49, -36, -29, -25, -8, 15, 25, 26],
    [0, 0, 1, 0, -2, -2, -1, 2, 4, 3, 2, 5, 9],
    13,
    414,
  ),
];
function drivePitch(h, lie) {
  // Aim for the next landing area, accounting for intervening crests.
  if (h.island && lie.z === 0 && lie.x === 0) return -7;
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
  if (h.height && lie.z === 0 && lie.x === 0) return { x: center(h, 18), z: 18 };
  if (h.height && lie.z < h.z - 32) {
    const ahead = Math.min(h.z, lie.z + 32);
    return { x: center(h, ahead), z: ahead };
  }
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
export const longPuttDistance = 15;
export function putting(h, lie, range = 18) {
  return distance(h, lie) <= range;
}
// Preserve the easy rhythm inside 5 m. The sweep keeps speeding up through
// 21 m, then cap the sweep speed for longer putts.
const puttDifficulty = (meters) => clamp((meters - 5) / 13, 0, 1);
export const puttSweep = (meters) => 1060 - (420 / 13) * clamp(meters - 2, 0, 19);

// Pick the starting phase and tempo once per attempt. Keep every pass through
// the centre predictable once the player has seen the dot move.
export function puttRhythm(meters, random = Math.random) {
  const difficulty = puttDifficulty(meters);
  if (!difficulty) return { offset: 0, tempo: 1 };
  return {
    offset: (random() * 2 - 1) * 0.32 * difficulty,
    tempo: 1 + (random() * 2 - 1) * 0.12 * difficulty,
  };
}

export function puttTarget(meters, ms, { offset = 0, tempo = 1 } = {}) {
  const phase = Math.PI * (offset + ms * tempo / puttSweep(meters));
  const x = -Math.cos(phase),
    y = 0.33 * Math.sin(2 * phase);
  const radius = clamp(1.75 / Math.max(1, meters), 0.08, 0.34) * (1 - 0.24 * puttDifficulty(meters));
  return { x, y, radius };
}
export function timedPutt(h, lie, { x, y }, range, effects) {
  const meters = distance(h, lie);
  const scale = 1 + 0.58 * clamp((meters - 1) / 5, 0, 1) + 1.3 * puttDifficulty(meters);
  return aimPutt(h, lie, x * scale, y * scale, range, effects);
}

export function aimPutt(h, lie, horizontal, vertical, range, effects) {
  const shot = stance(h, lie, defaults, range, effects);
  shot.aim += horizontal * 3.6;
  shot.pitch += vertical * 3.8;
  return shot;
}
export function powerTarget(h, lie, putt = putting(h, lie)) {
  return putt
    ? clamp(Math.round(distance(h, lie) / 0.28), 9, 100)
    : clamp(
        Math.round(distance(h, lie) / 1.11 + 2 * Math.max(0, ground(h, h.x, h.z) - ground(h, lie.x, lie.z))),
        18,
        90,
      );
}
// Look for the nearest open putting lane on the same distance circle.
// A tree close to the pin can require more relief than one step.
function straddle(h, lie, d) {
  if (d < 0.5) return null;
  const trees = (h.trees || []).filter((t) => distance(t, h) <= d + t.radius + 0.2);
  const branches = (h.branches || []).filter((b) => distance(b, h) < d + Math.hypot(b.dx, b.dz) + 0.4);
  const clear = (x, z) => {
    const dx = (h.x - x) / d,
      dz = (h.z - z) / d;
    if (
      trees.some((t) => {
        const along = clamp((t.x - x) * dx + (t.z - z) * dz, 0, d);
        return (t.x - x - along * dx) ** 2 + (t.z - z - along * dz) ** 2 < (t.radius + 0.17) ** 2;
      })
    )
      return false;
    // Check low branches against the centred putt arc, leaving overhead limbs alone.
    const start = ground(h, x, z) + 1.36;
    const rise = ground(h, h.x, h.z) + 1.89 - start;
    return !branches.some((b) => {
      const samples = Math.max(1, Math.ceil(Math.hypot(b.dx, b.dy, b.dz) / 0.12));
      for (let i = 0; i <= samples; i++) {
        const t = i / samples,
          bx = b.x + b.dx * t - x,
          bz = b.z + b.dz * t - z;
        const along = clamp(bx * dx + bz * dz, 0, d);
        const f = along / d;
        const by = b.y + b.dy * t - (start + rise * f - 0.785 * f * f);
        if ((bx - along * dx) ** 2 + (bz - along * dz) ** 2 + by ** 2 < ((b.radius || 0.058) + 0.18) ** 2)
          return true;
      }
      return false;
    });
  };
  if (clear(lie.x, lie.z)) return null;
  const angle = Math.atan2(lie.x - h.x, lie.z - h.z);
  for (let step = 0.65; step <= Math.PI * d; step += 0.12) {
    for (const side of [1, -1]) {
      const theta = angle - (side * step) / d;
      const x = h.x + d * Math.sin(theta),
        z = h.z + d * Math.cos(theta);
      if (clear(x, z)) return { x, z, side };
    }
  }
  return null;
}

export function stance(hole, lie, old = defaults, range, effects) {
  const putt = putting(hole, lie, range);
  const d = distance(hole, lie);
  const offset = putt && straddle(effects?.forest ? { ...hole, branches: [] } : hole, lie, d);
  const release = offset || lie;
  const rise = ground(hole, hole.x, hole.z) - ground(hole, release.x, release.z);
  // On Täby's steeper greens the old 20° limit put the centre of the
  // chains out of reach even on an otherwise perfectly timed putt.
  const angle = (Math.atan2(rise + 0.53, Math.max(1, d)) * 180) / Math.PI;
  const puttPitch = hole.height && d > 3 ? clamp(angle, -35, 38) : clamp(angle, -14, 20);
  return {
    ...defaults,
    style: putt ? 'PUTT' : throwStyle(effects?.leftHanded, isForehand(old.style)),
    disc: putt ? 0 : old.disc,
    ...effects,
    ...(offset && { straddle: offset }),
    aim: putt ? (Math.atan2(hole.x - release.x, hole.z - release.z) * 180) / Math.PI : lineUp(hole, lie),
    pitch: putt ? puttPitch : drivePitch(hole, lie),
    power: powerTarget(hole, lie, putt),
  };
}

// The guide integrates the same aerodynamic acceleration as the live disc in
// free air. Only the physics world resolves contact with the scenery.
export const DT = 1 / 120;
export const flightSteps = 12 / DT;
export const perfectBonus = 5;

const perfectEnd = 1500 + 120;

// Character speed affects the charge, but every player gets one real second of drift.
export function chargeTime(ms, speed) {
  return Math.min(ms * speed, perfectEnd) + Math.max(0, ms - perfectEnd / speed);
}

export function missSeverity(elapsedMs) {
  return clamp((elapsedMs - perfectEnd) / 1000, 0, 1);
}

export function chargePower(elapsedMs) {
  return { power: clamp(Math.floor(elapsedMs / 15), 5, 100), late: elapsedMs >= perfectEnd };
}

// Sample once on release so the preview stays steady and physics uses the same miss.
export function releaseThrow(settings, elapsedMs, random = Math.random) {
  const shot = { ...settings, ...chargePower(elapsedMs) };
  if (!shot.late || shot.style === 'PUTT') return shot;

  const severity = missSeverity(elapsedMs);
  const degrees = (limit) => Math.max(0.1, Math.round(limit * severity * 10) / 10);
  const direction = Math.floor(random() * 4);
  const horizontal = direction < 2;
  const drift = degrees(horizontal ? 1.5 : 1);
  const bank = degrees(2);
  const hyzer = random() < 0.5;
  shot[horizontal ? 'aim' : 'pitch'] += direction % 2 ? drift : -drift;
  shot.lean += bank * (hyzer ? -1 : 1) * shotSpin(shot);
  return shot;
}

export function isPerfect(shot) {
  return shot.power === 100 && !shot.late && !shot.slip && shot.style !== 'PUTT';
}

export function launch(h, s, lie) {
  const mold = bag[s.disc],
    putt = s.style === 'PUTT';
  const release = s.straddle || lie;
  const yaw = (s.aim * Math.PI) / 180,
    pitch = (s.pitch * Math.PI) / 180;
  const perfect = isPerfect(s);
  const rate = perfect ? 1 + (s.perfectBonus ?? perfectBonus) / 100 : s.power / 100;
  // Softer putts shed the same fraction of speed over a shorter carry.
  const carry = Math.max(2.52, 0.28 * s.power);
  const speed = putt ? 4 + rate * 18 : (4 + rate * (20 + mold.speed * 0.62)) * (s.speedFactor ?? 1);
  const dx = Math.sin(yaw),
    dz = Math.cos(yaw);
  return {
    mold: perfect && s.forest ? { ...mold, glide: mold.glide + 1 } : mold,
    putt,
    windX: (h.wind?.x ?? 0) * (s.windFactor ?? 1),
    windZ: (h.wind?.z ?? 0) * (s.windFactor ?? 1),
    dx,
    dz,
    speed,
    // Steep releases expose more of the underside to drag during the climb.
    climbDrag: 0.009 * (Math.max(0, s.pitch - 10) / 22) ** 2,
    spin: shotSpin(s),
    lean: putt ? 0 : s.lean,
    start: { x: release.x, y: stanceHeight(h, release) + 1.36, z: release.z },
    velocity: {
      x: dx * speed * Math.cos(pitch),
      z: dz * speed * Math.cos(pitch),
      y: speed * Math.sin(pitch),
    },
    puttDrag: 0.59 / Math.max(6, carry),
    puttDrop: 1.57 * (speed / carry) ** 2,
  };
}
export function air(f, v, t) {
  if (f.putt) {
    // Drag slows all axes together. Scale the drop with speed squared to
    // preserve the aimed arc, then shed lift as the slow putter stalls.
    const horizontal = Math.hypot(v.x, v.z);
    const ratio = horizontal / Math.hypot(f.velocity.x, f.velocity.z);
    const drag = f.puttDrag * horizontal;
    const headwind = -(f.windX * f.dx + f.windZ * f.dz);
    const lift = clamp((ratio - 0.42) / 0.18, 0, 1);
    return {
      x: -drag * v.x + 0.085 * f.windX,
      y: lift * (9.81 - f.puttDrop * ratio ** 2) - drag * v.y + 0.075 * headwind,
      z: -drag * v.z + 0.085 * f.windZ,
      bank: 0,
    };
  }
  const { speed, glide, turn, fade } = f.mold;
  // Stability and drag depend on airspeed. A headwind keeps the disc
  // turning for longer, while a tailwind brings the fade forward.
  const vx = v.x - f.windX, vz = v.z - f.windZ;
  const horizontal = Math.hypot(vx, vz);
  const groundSpeed = Math.hypot(v.x, v.z);
  const cruise = 11 + speed * 1.16;
  const ratio = horizontal / cruise;
  const fast = clamp((ratio - 0.62) * 1.5, 0, 1);
  // Turn depends on reaching cruising speed. Fade also needs time to develop
  // before landing, even for slow molds. Fade 1/2/3+ starts at about 19/20/22
  // m/s or earlier for fast drivers. The rating still controls bank strength.
  const fadeSpeed = Math.max(cruise, Math.min(25, 19 + 2 * fade));
  const slow = clamp((0.89 - horizontal / fadeSpeed) * 2.6, 0, 1);
  const bank = clamp(
    f.lean + f.spin * ((-turn * 8 * fast - fade * 12 * slow) * Math.min(1, t * 1.5)),
    -69,
    69,
  );
  // Bank redirects lift perpendicular to the current path. A force fixed to
  // the launch heading would keep accelerating the disc as it turns.
  const tilt = (bank * Math.PI) / 180;
  const turnRate = (9.4 * Math.sin(tilt) * Math.min(1, horizontal / 19)) / Math.max(19, horizontal);
  // As the disc sinks, the steeper airflow against its underside brakes
  // forward motion, especially on long downhill glides.
  const sink = clamp((-v.y - 1.85) / 4, 0, 1);
  const drag = (0.0065 + f.climbDrag * clamp(v.y / 3, 0, 1)) * horizontal + 0.16 * sink;
  // A positive bank lowers the right rim. Air travelling right catches
  // the underside, while air travelling left presses on the top plate.
  const cross = (f.windX * v.z - f.windZ * v.x) / Math.max(groundSpeed, 1);
  const plate = cross * Math.sin(tilt);
  const lift = clamp(
    8.7 +
      (glide - 4) * 0.24 +
      (groundSpeed - 19) * 0.107 -
      t * 0.19 -
      0.55 * (1 - fast) -
      4 * (1 - Math.cos(tilt)),
    0,
    9.71,
  );
  return {
    x: turnRate * vz - vx * drag,
    y: lift - v.y * 0.19 + plate * 0.55,
    z: -turnRate * vx - vz * drag,
    bank,
  };
}
export function simulate(h, s, lie = tee) {
  const f = launch(h, s, lie),
    v = { ...f.velocity },
    p = { ...f.start };
  const points = [];
  for (let i = 0; i <= flightSteps; i++) {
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

// Compare discs on the same level field, independent of the current lie and aim.
export function bagRanges(golfer) {
  const field = { x: 0, z: 300, height: () => 0 };
  return bag.map((_, disc) =>
    [75, 100].map((power) => {
      const shot = simulate(field, {
        ...defaults,
        style: throwStyle(golfer?.effects?.leftHanded, false),
        disc,
        pitch: 10,
        power,
        late: false,
        speedFactor: golfer?.speed,
        ...golfer?.effects,
      });
      return Math.round(shot.travel / 5) * 5;
    }),
  );
}
