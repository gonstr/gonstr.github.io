import { david, matchFor } from './matches';
import { scorecard } from './scorecard';
import { playerCheckpoint, rethrowPlayer, planRethrow, chooseThrow, finishThrow, nextStarter, partnerAtTee, partnerRound } from './partner';
const start = () => ({ throws: 0, history: [], partner: partnerRound() });
const drive = { result: 'Fairway', end: { x: 1, z: 55 } };
const chains = { result: 'Chains!' };
const play = (entry, result) => finishThrow(entry, result, entry.partner.turn, true, { x: 0, z: 75 });
test('Tom opens, then the farther player throws without overwriting each other’s lies', () => {
  const a = play(start(), drive);
  expect(a.partner.turn).toBe(false);
  expect(a.throws).toBe(0);
  const b = play(a, { ...drive, end: { x: 4, z: 60 } });
  expect(b.partner.turn).toBe(true);
  expect(b.partner.last.end.x).toBe(1);
  expect(b.history[0].end.x).toBe(4);
  const c = play(b, chains);
  expect(c.partner.turn).toBe(false);
  const d = play(c, drive);
  expect(d.partner.turn).toBe(false);
  expect(nextStarter(play(d, chains))).toBe(true);
});
test('a player who finishes first waits, and ties keep the previous starter', () => {
  const a = play(play(start(), drive), chains);
  expect(a.partner.turn).toBe(true);
  const b = play(a, drive);
  expect(b.partner.turn).toBe(true);
  const c = play(b, chains);
  expect(c.partner.turn).toBe(false);
  expect(nextStarter(c)).toBe(false);
  for (const opens of [true, false]) {
    const tie = play(play({ ...start(), partner: partnerRound(opens) }, chains), chains);
    expect(nextStarter(tie)).toBe(opens);
  }
});

test('either player can throw repeatedly while still farther away', () => {
  const short = { ...drive, end: { x: 0, z: 15 } };
  const wide = { ...drive, end: { x: 32, z: 73 } };
  for (const opens of [true, false]) {
    const first = play({ ...start(), partner: partnerRound(opens) }, drive);
    expect(first.partner.turn).toBe(!opens);
    const second = play(first, short);
    expect(second.partner.turn).toBe(!opens);
    const third = play(second, wide);
    expect(third.partner.turn).toBe(!opens);
    expect(play(third, drive).partner.turn).toBe(opens);
  }
});

function pairedShot(n, entry, bot, result, roll = 0) {
  return finishThrow(
    entry,
    { points: [{ x: 0, z: 71 }], ...result },
    bot,
    true,
    { n, par: 3, x: 0, z: 75 },
    roll,
  );
}

test.each([
  ['11', 'flower'],
  ['15', 'rest'],
  ['16', 'exchange'],
  ['17', 'kiss'],
])('the scene on %s waits until both players finish', (n, kind) => {
  const first = pairedShot(n, start(), true, drive);
  const second = pairedShot(n, first, false, drive);
  const third = pairedShot(n, second, true, chains);
  expect(third.moment).toBeNull();
  const last = pairedShot(n, third, false, { ...chains, settings: { disc: 4 } });
  expect(last.moment).toMatchObject({ kind, finished: true, disc: 4 });
  expect(last.partner.flower).toBe(n === '11');
  expect(last.throws).toBe(2);
  expect(last.partner.throws).toBe(2);
  expect(last.partner.turn).toBe(false);
});

test('tree reactions distinguish the same tree and never repeat on the hole', () => {
  const tree = { ...drive, tree: '1,34' };
  const a = pairedShot('10', start(), true, tree);
  expect(a.moment.kind).toBe('tree');
  expect(pairedShot('10', a, false, { ...tree, tree: '1,35' }).moment).toBeNull();
  expect(pairedShot('10', a, false, tree).moment).toBeNull();
  const quiet = pairedShot('10', start(), true, tree, 0.8);
  expect(quiet.moment).toBeNull();
  expect(pairedShot('10', quiet, false, { ...tree, tree: '1,35' }, 0.7).moment).toBeNull();
  const b = pairedShot('10', quiet, false, tree);
  expect(b.moment.kind).toBe('laugh');
  expect(pairedShot('10', b, true, tree).moment).toBeNull();
});

test('paired reactions leave solo play alone and use actual shot outcomes', () => {
  expect(pairedShot('9', { history: [], throws: 0 }, false, drive).moment).toBeUndefined();
  const a = pairedShot('9', start(), true, drive);
  expect(pairedShot('9', a, false, drive).moment.kind).toBe('five');
  expect(pairedShot('9', a, false, chains).moment.kind).toBe('ace');
  const miss = { ...drive, settings: { style: 'PUTT' } };
  const b = pairedShot('13', start(), true, miss);
  expect(b.moment.kind).toBe('oops');
  const c = pairedShot('13', pairedShot('13', start(), true, miss, 0.7), false, miss);
  expect(c.moment).toBeNull();
  const d = pairedShot('13', c, true, chains, 0.7);
  expect(pairedShot('13', d, false, chains).moment).toBeNull();
  const e = pairedShot('13', d, false, miss);
  expect(e.moment.kind).toBe('comfort');
  expect(pairedShot('13', e, false, chains).moment).toBeNull();
  const quiet = pairedShot('13', d, false, miss, 0.6);
  expect(pairedShot('13', quiet, false, chains).moment.kind).toBe('bump');
});

test('minor reactions are occasional and hole 12 has no scripted ending', () => {
  const a = pairedShot('12', start(), true, drive);
  const b = pairedShot('12', a, false, drive);
  expect(pairedShot('12', b, true, chains, 0.49).moment.kind).toBe('birdie');
  const quiet = pairedShot('12', b, true, chains, 0.5);
  expect(quiet.moment).toBeNull();
  expect(pairedShot('14', quiet, false, chains, 0).moment).toBeNull();
  for (const n of ['12', '14', '15', '18']) {
    expect(pairedShot(n, quiet, false, chains, 0.8).moment).toBeNull();
  }
  expect(pairedShot('12', quiet, false, chains, 0).moment).toBeNull();
  expect(pairedShot('16', quiet, false, chains, 0.99).moment.kind).toBe('exchange');
});

test.each([0.1, 0.9])('David declares exactly one free rethrow per match (%s)', (roll) => {
  let planned = planRethrow(() => roll);
  let count = 0;
  for (const n of ['4', '6']) {
    const hole = { n, x: 0, z: 85, layoutZ: 85, line: [0, 0], height: () => 0 };
    const entry = start();
    const settings = chooseThrow(hole, entry.partner, () => 0.5, planned);
    const miss = { ...drive, settings };
    const result = finishThrow(entry, miss, true, true, hole);
    expect(finishThrow(entry, miss, false, true, hole).retry).toBeUndefined();
    if (result.retry) {
      count++;
      expect(result.partner).toMatchObject({ turn: true, throws: 0, last: null });
      planned = 'used';
      const replacement = chooseThrow(hole, result.partner, () => 0.5, planned);
      expect(replacement.trick).toBeUndefined();
      expect(replacement.minRemaining).toBe(15);
      expect(chooseThrow(hole, entry.partner, () => 0.5, planned).minRemaining).toBeUndefined();
      expect(finishThrow(entry, { ...drive, settings: replacement }, true, true, hole).partner.throws).toBe(
        1,
      );
    }
  }
  expect(count).toBe(1);
});

test('David finishes with a high five and a separate five-hole card before solo 8B', () => {
  const holes = ['2', '3', '4', '5', '6', '7', '8B', '9'].map((n) => ({ n, par: 3 }));
  const round = holes.map((h) => {
    if (matchFor(h.n) !== david) return {};
    const first = finishThrow(start(), chains, true, true, h);
    expect(first.moment).toMatchObject({ kind: 'five', line: 'Did you see that!?', finished: false });
    expect(first.partner.turn).toBe(false);
    const end = finishThrow({ ...first, moment: null }, chains, false, true, h);
    expect(end.moment?.kind).toBe(h.n === '7' ? 'five' : undefined);
    return end;
  });
  expect(scorecard(holes, round, david)).toMatchObject({ played: 5, par: 15, you: 5, david: 5 });
  expect(scorecard(holes, round).played).toBe(0);
  expect(matchFor('8B')).toBeUndefined();
});

test('the player opens on 3, David follows, and Tom still opens on 9', () => {
  const hole = { n: '3', x: 0, z: 85 };
  const partner = partnerAtTee(hole, true);
  expect(partner.turn).toBe(false);
  expect(finishThrow({ ...start(), partner }, drive, false, true, hole).partner.turn).toBe(true);
  expect(partnerAtTee({ n: '9' }).turn).toBe(true);
});

test('even a wild trick shot on 7 counts immediately without a retry', () => {
  const miss = { ...drive, settings: { trick: true } };
  const result = finishThrow(start(), miss, true, true, { n: '7', x: -20, z: 77 }, 0);
  expect(result.retry).toBeUndefined();
  expect(result.partner).toMatchObject({ throws: 1, last: miss, turn: false });
});

test('David varies his excuses and only blames a tree after hitting one', () => {
  const line = (tree, roll) =>
    finishThrow(start(), { ...drive, tree, settings: { trick: true } }, true, true, { n: '4' }, roll).retry;
  expect(line(1, 0.8)).toContain('That tree moved');
  expect(line(undefined, 0.8)).not.toContain('tree');
  expect(line(undefined, 0)).not.toEqual(line(undefined, 0.99));
});

test.each(['4', '14'])('partner putting on %s gets less accurate beyond five metres', (n) => {
  const hole = { n, x: 0, z: 20, trees: [], branches: [], height: () => 0 };
  const miss = (meters) => {
    const partner = { last: { end: { x: 0, z: 20 - meters } }, throws: 1 };
    const plan = chooseThrow(hole, partner, () => 0.75);
    const centered = chooseThrow(hole, partner, () => 0.5);
    return { line: plan.aim - centered.aim, height: plan.pitch - centered.pitch };
  };
  expect(miss(5).line).toBeCloseTo(0.9);
  expect(miss(12).line).toBeGreaterThan(3);
  expect(miss(12).height).toBeGreaterThan(2);
});

test.each(['4', '9'])('a loose release on %s can miss in either direction and lose power', (n) => {
  const h = { n, x: 0, z: 80, layoutZ: 80, line: [0, 0], height: () => 0 };
  const plan = (roll) => {
    const values = [0.1, roll, roll];
    return chooseThrow(h, partnerRound(), () => values.shift() ?? 0.1);
  };
  const clean = chooseThrow(h, partnerRound(), () => 0.5);
  expect(plan(0.1).aim).toBeLessThan(clean.aim - 5);
  expect(plan(0.9).aim).toBeGreaterThan(clean.aim + 5);
  expect(plan(0.1).power).toBeLessThan(clean.power - 10);
});

test('a rethrow keeps the partner’s completed drive and restores only the human lie', () => {
  const tee = { ...start(), partner: partnerRound(false) };
  expect(rethrowPlayer(tee)).toBe(tee);
  const first = pairedShot('3', tee, false, drive);
  const second = pairedShot('3', first, true, { ...drive, end: { x: 0, z: 71 } });
  const shot = pairedShot('3', second, false, chains);
  const finished = pairedShot('3', shot, true, chains);
  const replay = rethrowPlayer({ ...finished, checkpoint: playerCheckpoint(second, {}) });
  expect(replay.history).toEqual(first.history);
  expect(replay.throws).toBe(1);
  expect(replay.partner).toMatchObject({ last: chains, throws: 2, opens: false, turn: false });
  expect(replay.score).toBeUndefined();
  expect(rethrowPlayer(replay)).toBe(replay);
  expect(pairedShot('3', replay, false, chains).score).toEqual({ you: 2, david: 2 });
});

test('a rethrow during a partner flight counts their landing and gives the human the next turn', () => {
  const opening = pairedShot('9', start(), true, drive);
  const human = pairedShot('9', opening, false, { ...drive, end: { x: 0, z: 74 } }, 1);
  const waiting = rethrowPlayer({ ...human, checkpoint: playerCheckpoint(opening, {}) }, true);
  expect(waiting.partner.turn).toBe(true);
  const next = pairedShot('9', waiting, true, drive, 1);
  expect(next.throws).toBe(0);
  expect(next.history).toEqual([]);
  expect(next.partner).toMatchObject({ throws: 2, turn: false, last: drive });
  expect(next.rethrowPending).toBe(false);
});
