/** @jest-environment node */
import { createPhysics, loadPhysics } from './physics';
import { groundMesh } from './landscape';
import { bag, center, distance, holes, simulate, stance, tee, width } from './course';
import { progress, matches, challenges, loadCompleted, saveKey, teeDisc } from './challenges';

beforeAll(async () => {
  await loadPhysics();
});

test('tee selections follow only the opening challenge and keep compatible discs', () => {
  expect(holes.map((h) => bag[teeDisc(h.id)].name)).toEqual([
    'Grove',
    'Lynx',
    'Flint',
    'Willow',
    'Willow',
    'Flint',
    'Aurora',
    'Kite',
    'Lynx',
  ]);
  expect(teeDisc(1, 5)).toBe(5);
  expect(teeDisc(4, 8)).toBe(2);
  expect(teeDisc(8, 7)).toBe(7);
});

test.each(holes)('$name allows unlimited Free Play without earning challenge credit', (h) => {
  const throws = Array(h.par + 10).fill({ result: 'Fairway' });
  expect(progress(h.id, throws, true)).toEqual({
    passed: false,
    over: false,
    count: 0,
    steps: [],
    limit: null,
  });
  expect(progress(h.id, [...throws, { result: 'Chains!' }], true)).toMatchObject({
    over: true,
    passed: false,
  });
});

// Disc index, lean, aim, pitch, power, and optional forehand.
const routes = [
  [[3, 0, 0, 2, 80]],
  [
    [6, -12, 13, 18, 92],
    [9, 5, -22, 16, 90],
    [3, 0, -8, 16, 85],
  ],
  [[1, 10, 1, 4, 97, true]],
  [
    [2, -12, -4, 4, 90],
    [3, 0, 0, 19, 85],
  ],
  [
    [2, 0, -6, 10, 90],
    [5, -20, 7, 14, 95],
    [3, 0, -44, 10, 61],
  ],
  [[1, -20, 8, 22, 99]],
  [
    [8, 0, -16, -8, 95, true],
    [6, 0, -15, 1, 75],
    [3, 0, 12, 2, 55],
  ],
  [[7, 22, 13, 15, 90]],
  [
    [10, -20, 28, 19, 95],
    [8, 0, -6, 15, 95, true],
    [9, 5, 25, 16, 93],
    [3, 0, 11, 13, 75],
  ],
];
const results = new Map();
function trial(h) {
  if (!results.has(h.id)) results.set(h.id, playRoute(h, routes[h.id]));
  return results.get(h.id);
}
function playRoute(h, route) {
  const physics = createPhysics(h);
  const terrain = groundMesh(h);
  const shots = [];
  let lie = tee;
  function play(settings) {
    physics.start(settings, lie);
    const shot = physics.advance(13, () => {});
    shots.push(shot);
    lie = shot.end;
  }
  try {
    physics.terrain(terrain);
    for (const [disc, lean, aim, pitch, power, fore] of route) {
      expect(stance(h, lie).style).not.toBe('PUTT');
      play({ disc, lean, aim, pitch, power, style: fore ? 'RHFH' : 'RHBH' });
    }
    const putt = stance(h, lie);
    if (putt.style === 'PUTT') play(putt);
    return shots;
  } finally {
    physics.dispose();
    terrain.dispose();
  }
}
test.each(holes)('$name can complete its challenge and sink the putt within par', (h) => {
  const shots = trial(h);
  expect(shots.at(-1).settings.style).toBe('PUTT');
  expect(shots.at(-1).result).toBe('Chains!');
  expect(progress(h.id, shots.slice(0, -1)).passed).toBe(false);
  expect(progress(h.id, shots).passed).toBe(true);
  expect(progress(h.id, shots.slice(-1)).passed).toBe(false);
  // Keep the flight identical to isolate the disc requirement from the shape.
  const wrongDiscs = [[0], [3], [0], [5], [5, 0], [7], [5], [1], []];
  wrongDiscs[h.id].forEach((disc, i) => {
    const shot = shots[i];
    expect(matches(challenges[h.id][i], { ...shot, settings: { ...shot.settings, disc } })).toBe(false);
  });
});
test.each([
  [6, -25, 20], // Lynx used to leave a 5 m putt.
  [7, -35, 40], // Maximum hyzer with Kite over the bend.
])('Birch Ridge requires an approach after a full-power hyzer with disc %i', (disc, lean, aim) => {
  const [drive] = playRoute(holes[1], [[disc, lean, aim, 32, 100]]);
  expect(matches(challenges[1][0], drive)).toBe(true);
  expect(distance(drive.end, holes[1])).toBeGreaterThan(80);
});
test('a moderate Willow turnover opens the left bend for a pushing backhand hyzer', () => {
  const [drive, hyzer] = trial(holes[4]);
  expect(drive.result).toBe('Fairway');
  expect(hyzer.result).toBe('Fairway');
  expect(distance(hyzer.end, holes[4])).toBeLessThan(75);
  const push = challenges[4][1];
  for (const override of [{ disc: 6 }, { style: 'RHFH' }, { lean: -5 }]) {
    expect(matches(push, { ...hyzer, settings: { ...hyzer.settings, ...override } })).toBe(false);
  }
  expect(matches(push, { ...hyzer, airCount: 150 })).toBe(false);
  const straight = {
    ...hyzer,
    settings: { ...hyzer.settings, aim: 0 },
    points: hyzer.points.map((p) => ({ ...p, x: drive.end.x })),
  };
  expect(matches(push, straight)).toBe(false);
});
test('even a long Willow drive leaves a corner to round on Serpentine Pass', () => {
  const h = holes[4];
  const shots = playRoute(h, [
    [2, 0, -7, 16, 99],
    [5, -27, 7, 14, 95],
    [3, 0, -43, 8, 51],
  ]);
  const [drive, hyzer] = shots;
  const bend = 174;
  const inside = center(h, bend) - width(h, bend);
  const lie = drive.end;
  const straight = lie.x + ((h.x - lie.x) * (bend - lie.z)) / (h.z - lie.z);
  expect(drive.travel).toBeGreaterThan(120);
  expect(bend - lie.z).toBeGreaterThan(40);
  expect(straight).toBeLessThan(inside);
  expect(hyzer.points.find((p) => p.z >= bend).x).toBeGreaterThan(inside);
  expect(hyzer.result).toBe('Fairway');
  expect(hyzer.end.x).toBeLessThan(lie.x - 25);
  expect(progress(h.id, shots).passed).toBe(true);
});
test('Willow into Aurora can earn a birdie putt on Serpentine Pass', () => {
  const shots = playRoute(holes[4], [
    [2, 0, -7, 16, 99],
    [8, -10, -7, 16, 99],
  ]);
  expect(shots[2]?.settings.style).toBe('PUTT');
  expect(progress(4, shots).passed).toBe(true);
});
test('a perfect Willow turnover leaves space for a pushing hyzer', () => {
  const shots = playRoute(holes[4], [
    [2, 0, -10, 16, 100],
    [8, -10, -16, 16, 96],
  ]);
  expect(distance(shots[0].end, holes[4])).toBeGreaterThan(110);
  expect(shots[2]?.settings.style).toBe('PUTT');
  expect(progress(4, shots).passed).toBe(true);
});
test('a high full-power Willow turnover leaves room on Serpentine Pass', () => {
  const [drive] = playRoute(holes[4], [[2, 5, 5, 32, 100]]);
  expect(matches(challenges[4][0], drive)).toBe(true);
  expect(distance(drive.end, holes[4])).toBeGreaterThan(80);
});
test('a full-power Summit spike and Willow turnover leave room for the Homeward flex', () => {
  const shots = playRoute(holes[8], [
    [10, -35, 49, 32, 100],
    [2, -5, -14, 32, 100, true],
  ]);
  expect(progress(8, shots).count).toBe(2);
  expect(distance(shots[1].end, holes[8])).toBeGreaterThan(180);
});
test('the finish requires three throws in order, before contact and within par', () => {
  const [spike, reverse, flex, approach, putt] = trial(holes[8]);
  expect(distance(reverse.end, holes[8])).toBeGreaterThan(100);
  expect(progress(8, [spike, reverse, putt]).passed).toBe(false);
  expect(progress(8, [spike, flex, reverse, approach, putt]).passed).toBe(false);
  expect(progress(8, [reverse, spike]).count).toBe(1);
  expect(matches(challenges[8][0], { ...spike, airCount: 10 })).toBe(false);
  expect(progress(8, [spike, reverse, flex, reverse, reverse, putt]).passed).toBe(false);
});
test('a weak hyzer that never flips cannot earn the flip', () => {
  const [shot] = trial(holes[3]);
  expect(matches(challenges[3][0], { ...shot, points: shot.points.map((p) => ({ ...p, bank: -12 })) })).toBe(
    false,
  );
});
test.each([
  ['[2,4,8,3]', 2],
  ['[3,4,3,4,5,3]', 6],
  ['4', 4],
  ['9', 9],
  ['10', 0],
  ['-1', 0],
  ['oops', 0],
])('loads completed holes from %s', (saved, expected) => {
  global.localStorage = { getItem: (key) => (key === saveKey ? saved : null) };
  try {
    expect(loadCompleted()).toBe(expected);
  } finally {
    delete global.localStorage;
  }
});

test.each([
  [3, 'Flint'],
  [4, 'Willow'],
  [5, 'Willow'],
  [6, 'Flint'],
  [7, 'Aurora'],
  [8, 'Kite'],
])('hole %i names the required disc in both the title and tip', (hole, name) => {
  const step = challenges[hole - 1][0];
  expect(step.title).toContain(name);
  expect(step.tip).toContain(name);
});

test('a flex needs a long backhand with a right drift and a left recovery in the air', () => {
  const flex = challenges[8][2];
  // Aim east so the turn and fade are measured relative to the throw.
  const shot = {
    settings: { style: 'RHBH', disc: 8, lean: 0, pitch: 5, aim: 90 },
    points: [
      [0, 0],
      [35, -6],
      [70, -3],
    ].map(([x, z]) => ({ x, z, y: 2, bank: 0 })),
  };
  expect(matches(flex, shot)).toBe(true);
  expect(matches(flex, { ...shot, settings: { ...shot.settings, style: 'RHFH' } })).toBe(false);
  expect(matches(flex, { ...shot, points: shot.points.map((p) => ({ ...p, x: p.x / 2 })) })).toBe(false);
  const wide = { ...shot.points[1], x: 65 };
  const turnover = [...shot.points.slice(0, 2), wide, shot.points[2]];
  expect(matches(flex, { ...shot, points: turnover, airCount: 3 })).toBe(false);
  expect(matches(flex, { ...shot, points: shot.points.map((p) => ({ ...p, z: -p.z })) })).toBe(false);
});

test('Homeward needs upward aim as well as 20° hyzer', () => {
  const hole = holes[8];
  const step = challenges[8][0];
  const drive = (settings) => ({ settings, ...simulate(hole, settings, tee) });
  const low = { ...stance(hole, tee), lean: -20 };
  expect(matches(step, drive(low))).toBe(false);
  expect(step.feedback(drive(low))).toContain('Raise Aim');
  for (const pitch of [18, 17.999999999]) {
    const high = drive({ ...low, pitch });
    expect(matches(step, high)).toBe(true);
    expect(step.feedback(high)).toBeNull();
  }
});
