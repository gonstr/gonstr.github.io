/** @jest-environment node */
import { createPhysics, loadPhysics } from './physics';
import { groundMesh } from './landscape';
import { holes, stance, tee } from './course';
import { progress, matches, quests, loadBest, saveKey } from './quests';

beforeAll(async () => {
  await loadPhysics();
});

// Disc index, lean, aim, pitch, power, and optional forehand.
const routes = [
  [[3, 0, 0, 2, 80]],
  [
    [6, -12, -1, 19, 90],
    [3, 0, -21, 10, 80],
  ],
  [[1, 12, 4, 2, 95, true]],
  [
    [2, -12, -4, 4, 90],
    [3, 0, 0, 19, 85],
  ],
  [
    [2, 0, 3, 12, 95],
    [6, 12, -23, -5, 100, true],
    [3, 0, -39, 10, 75],
  ],
  [[1, -22, 5, 22, 78]],
  [
    [8, 0, -16, -8, 95, true],
    [6, 0, -15, 1, 75],
    [3, 0, 12, 2, 55],
  ],
  [[7, 25, 13, 20, 60]],
  [
    [7, -21, -2, 19, 50],
    [5, 0, 19, -3, 100, true],
    [9, 0, 39, 22, 100],
  ],
];
const results = new Map();
function trial(h) {
  if (results.has(h.id)) return results.get(h.id);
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
    for (const [disc, lean, aim, pitch, power, fore] of routes[h.id]) {
      expect(stance(h, lie).style).not.toBe('PUTT');
      play({ disc, lean, aim, pitch, power, style: fore ? 'RHFH' : 'RHBH' });
    }
    const putt = stance(h, lie);
    expect(putt.style).toBe('PUTT');
    play(putt);
    results.set(h.id, shots);
    return shots;
  } finally {
    physics.dispose();
    terrain.dispose();
  }
}
test.each(holes)('$name can complete its quest and sink the putt within par', (h) => {
  const shots = trial(h);
  expect(shots.at(-1).result).toBe('Chains!');
  expect(progress(h.id, shots.slice(0, -1)).passed).toBe(false);
  expect(progress(h.id, shots).passed).toBe(true);
  expect(progress(h.id, shots.slice(-1)).passed).toBe(false);
  // Keep the flight identical to isolate the disc requirement from the shape.
  const wrongDiscs = [[0], [3], [0], [5], [5, 0], [7], [5], [1], []];
  wrongDiscs[h.id].forEach((disc, i) => {
    const shot = shots[i];
    expect(matches(quests[h.id][i], { ...shot, settings: { ...shot.settings, disc } })).toBe(false);
  });
});
test('the finish requires both throws in order, before contact and within par', () => {
  const [spike, reverse] = trial(holes[8]);
  expect(progress(8, [reverse, spike]).count).toBe(1);
  expect(matches(quests[8][0], { ...spike, airCount: 10 })).toBe(false);
  expect(
    progress(8, [spike, reverse, reverse, reverse, reverse, { ...reverse, result: 'Chains!' }]).passed,
  ).toBe(false);
});
test('a weak hyzer that never flips cannot earn the flip', () => {
  const [shot] = trial(holes[3]);
  expect(matches(quests[3][0], { ...shot, points: shot.points.map((p) => ({ ...p, bank: -12 })) })).toBe(
    false,
  );
});
test('only consecutive valid scores unlock holes', () => {
  global.localStorage = { getItem: (key) => (key === saveKey ? '[2,4,8,3]' : null) };
  expect(loadBest()).toEqual([2, 4]);
  global.localStorage.getItem = () => 'oops';
  expect(loadBest()).toEqual([]);
  delete global.localStorage;
});

test.each([
  [3, 'Flint'],
  [4, 'Willow'],
  [5, 'Willow'],
  [6, 'Flint'],
  [7, 'Aurora'],
  [8, 'Kite'],
])('hole %i names the required disc in both the title and tip', (hole, name) => {
  const step = quests[hole - 1][0];
  expect(step.title).toContain(name);
  expect(step.tip).toContain(name);
});
