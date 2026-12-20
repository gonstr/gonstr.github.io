import {
  botShot,
  canRetry,
  choices,
  earlyTreeHit,
  playerStance,
  ids,
  meter,
  newHole,
  next,
  roster,
  seatPlayer,
  totals,
  useRetry,
} from '../friends/round';
import { defaults, holes, simulate, timedPutt } from './course';

const h = { ...holes[0], n: '5', x: 0, z: 65, layoutZ: 65, height: () => 0, trees: [], branches: [] };
test('all three tee off in order before the farthest plays, including consecutive throws', () => {
  const scores = newHole();
  for (const i of ids) {
    expect(next(ids, scores, h)).toBe(i);
    scores[i].shots++;
    scores[i].lie = { x: 0, z: 20 + i * 10 };
  }
  expect(next(ids, scores, h)).toBe(0);
  scores[0].lie.z = 25;
  expect(next(ids, scores, h)).toBe(0);
  scores[0].done = true;
  expect(next(ids, scores, h)).toBe(1);
  scores.forEach((s) => (s.done = true));
  expect(next(ids, scores, h)).toBeUndefined();
  expect(
    totals([
      { par: 4, scores: [3, 4, 5] },
      { par: 3, scores: [3, 2, 4] },
    ]),
  ).toEqual([-1, -1, 2]);
});

test('Paul leads Sunday Three at 120% carry, ahead of David at 110%', () => {
  const [david, maxi, tom, kevin, paul] = choices.map(
    (r) => simulate({ ...h, z: 400 }, { ...defaults, pitch: 14, speedFactor: r.speed }).travel,
  );
  expect(paul / tom).toBeCloseTo(1.2, 2);
  expect(david / tom).toBeCloseTo(1.1, 2);
  expect(kevin / tom).toBeCloseTo(1.05, 2);
  expect(maxi / tom).toBeCloseTo(0.9, 1);
  expect(roster[0].meter).toBeGreaterThan(roster[2].meter);
  expect(roster[1].meter).toBeLessThan(roster[2].meter);
  expect(meter(1, 15, 320 * roster[1].putting).x).toBeCloseTo(0);
  expect(meter(1, 2, 200)).toEqual(meter(2, 2, 200));
});

test('David and Tom share Good putting for human and computer play', () => {
  expect(meter(0, 15, 210)).toEqual(meter(2, 15, 210));
  const player = { ...newHole()[0], lie: { x: 0, z: 50 }, shots: 1 };
  const putt = (id) => botShot(id, h, player, () => 0.8);
  expect(putt(0)).toEqual({ ...putt(2), leftHanded: true, player: 0, style: 'PUTT' });
});

test('David can miss hole five and only retries a poor drive', () => {
  const plan = (roll) => botShot(0, h, newHole()[0], () => roll);
  expect(plan(0.2).aim).not.toBe(plan(0.8).aim);
  const shot = { settings: plan(0.2), tree: 'trunk', travel: 4, end: { x: 0, z: 4 } };
  expect(useRetry(h, newHole()[0], shot)).toBe(true);
  expect(useRetry(h, newHole()[0], { ...shot, result: 'Chains!' })).toBe(false);
});

test('Maxi favours backhand and only David has the big spike hyzers', () => {
  const shots = ids.map((i) =>
    Array.from({ length: 18 }, (_, k) =>
      botShot(i, { ...h, n: k === 7 ? '8B' : String(k + 1) }, newHole()[i], () => 0.5),
    ),
  );
  expect(shots[0].every(s => s.style === 'LHBH' || s.style === 'LHFH')).toBe(true);
  expect(shots[1].filter((s) => s.style === 'RHFH')).toHaveLength(1);
  expect(shots.map((row) => row.filter((s) => s.lean >= 20).length)).toEqual([3, 0, 0]);
});

test.each(['1', '4', '6', '13', '18'])('David judges the actual lie on hole %s', (n) => {
  const hole = { ...h, n };
  const david = newHole()[0];
  const retry = (z, tree, style = 'RHBH') =>
    useRetry(hole, david, { settings: { style }, tree, end: { x: 0, z } });
  expect(retry(32, 'trunk')).toBe(true);
  expect(retry(32, null)).toBe(false);
  expect(retry(58, 'branch')).toBe(false);
  expect(retry(7, null)).toBe(true);
  expect(retry(7, 'trunk', 'PUTT')).toBe(false);
});

test('only David can replay two misses in a round', () => {
  expect(ids.map((id) => canRetry(id, 0, 'Fairway'))).toEqual([true, false, false]);
  expect(canRetry(0, 0, 'Chains!')).toBe(false);
  expect(canRetry(0, 1, 'Rough')).toBe(true);
  expect(canRetry(0, 2, 'Rough')).toBe(false);
});

test('only Maxi can putt from 21 m, with the same power on human and AI releases', () => {
  const lie = { x: 0, z: h.z - 21 };
  expect(ids.map((id) => playerStance(id, h, lie).style)).toEqual(['LHBH', 'PUTT', 'RHBH']);
  expect(playerStance(1, h, { ...lie, z: lie.z - 0.01 }).style).toBe('RHBH');
  const human = timedPutt(h, lie, { x: 0, y: 0 }, roster[1].puttRange);
  const bot = botShot(1, h, { lie, shots: 1 }, () => 0.5);
  expect(human).toMatchObject({ style: 'PUTT', power: 75 });
  expect(bot).toEqual({ ...human, player: 1 });
});

test('only prompt when both the tree and the landing are within half the projected throw', () => {
  expect(earlyTreeHit({ treeDistance: 40, travel: 40 }, 80)).toBe(true);
  expect(earlyTreeHit({ treeDistance: 15, travel: 40.1 }, 80)).toBe(false);
  expect(earlyTreeHit({ treeDistance: 41, travel: 32 }, 80)).toBe(false);
  expect(earlyTreeHit({ travel: 12 }, 80)).toBe(false);
  expect(earlyTreeHit({ treeDistance: 15, travel: 22 }, 40)).toBe(false);
});

test('only computer David gets the long-putt limit on a mulligan', () => {
  const retry = { ...newHole()[0], retry: true };
  expect(ids.map((id) => botShot(id, h, retry).minRemaining)).toEqual([15, undefined, undefined]);
  expect(playerStance(0, h, retry.lie).minRemaining).toBeUndefined();
  expect(botShot(0, h, newHole()[0]).minRemaining).toBeUndefined();
});

test('Kevin takes the third seat against David and Maxi', () => {
  try {
    const id = seatPlayer(3);
    expect(id).toBe(2);
    expect(roster.map(g => g.name)).toEqual(['David', 'Maxi', 'Kevin']);
    expect(playerStance(id, h, { x: 0, z: 42 }).style).toBe('PUTT');
    expect(playerStance(id, h, newHole()[id].lie).style).toBe('RHBH');
  } finally {
    seatPlayer(2);
  }
  expect(roster[2].name).toBe('Tom');
});

test('Paul brings Champ Luck and his putting range to Sunday Three', () => {
  try {
    const id = seatPlayer(4);
    expect(roster.map(g => g.name)).toEqual(['David', 'Maxi', 'Paul McBeth']);
    expect(playerStance(id, h, { x: 0, z: 40 }).style).toBe('PUTT');
    expect(playerStance(id, h, newHole()[id].lie).champLuck).toBe(0.8);
  } finally {
    seatPlayer(2);
  }
});
