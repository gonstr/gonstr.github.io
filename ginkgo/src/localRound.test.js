import { advanceLocal, golferStance, golfers, localStance, localTotals, playerCharge, playerTarget, recordLocal, startLocal, takeMulligan } from './localRound';
import { defaults, holes, launch, releaseThrow, simulate, tee } from './course';

const [david, maxi, tom, anna] = golfers;
const hole = holes[0];

function play(game, lineup, z, disc = 3) {
  const hit = z === undefined;
  return recordLocal(game, lineup, hole, {
    settings: { player: game.turn, disc, style: 'RHBH' },
    result: hit ? 'Chains!' : 'Fairway',
    end: { x: 0, z: hit ? hole.z : z },
  });
}

test('four human players tee off in selection order and then play farthest first', () => {
  const lineup = [anna, tom, maxi, david];
  let game = startLocal(lineup);
  for (const [i, z] of [60, 10, 50, undefined].entries()) {
    expect(game.turn).toBe(i);
    expect(localStance(game, lineup, hole).player).toBe(i);
    game = play(game, lineup, z, i + 1);
  }
  expect(game.turn).toBe(1);
  expect(localStance(game, lineup, hole).disc).toBe(2);
  game = play(game, lineup, 15);
  expect(game.turn).toBe(1);
  game = play(game, lineup);
  expect(game.turn).toBe(2);
  game = play(game, lineup);
  expect(game.turn).toBe(0);
  game = play(game, lineup);
  expect(game.complete).toBe(true);
  expect(localTotals(game)).toEqual([-1, 0, -1, -2]);
  game = advanceLocal(game);
  expect(game.order).toEqual([3, 0, 2, 1]);
  expect(game.turn).toBe(3);
  expect(game.players.every((p) => p.shots === 0 && p.lie === tee)).toBe(true);
});

test('David can keep a miss and spend his single rethrow later without changing anyone else', () => {
  const lineup = [tom, david];
  let game = play(startLocal(lineup), lineup, 60);
  game = play(game, lineup, 20);
  expect(game.pending).toBeTruthy();
  game = recordLocal(game, lineup, hole, game.pending);
  expect(game.used).toBe(false);
  const before = game.players[0];
  game = takeMulligan(play(game, lineup, 23, 7));
  expect(game.players[1]).toMatchObject({ shots: 1, lie: { x: 0, z: 20 }, disc: 7 });
  expect(game.players[0]).toBe(before);
  expect(game.turn).toBe(1);
  game = play(game, lineup, 75);
  expect(game.pending).toBeFalsy();
  game = play(play(game, lineup), lineup);
  expect(advanceLocal(game).used).toBe(true);
});

test('Maxi gets the longer putt range and slower putting meter, Anna gets less late drift', () => {
  const lineup = [maxi, anna];
  const game = startLocal(lineup);
  game.players[0].lie = { x: 0, z: hole.z - 20 };
  expect(localStance(game, lineup, hole).style).toBe('PUTT');
  expect(playerTarget(maxi, 15, 320 * 1.36).x).toBeCloseTo(0);
  const shot = localStance({ ...game, turn: 1 }, lineup, hole);
  expect(shot.speedFactor).toBe(anna.speed);
  expect(releaseThrow(shot, 2620, () => 0).lean).toBe(-1);
  expect(releaseThrow(shot, 1500, () => 0).lean).toBe(0);
});

test.each([2, 3, 4])('%i local players complete an 18-hole round without duplicating scores', (count) => {
  const lineup = golfers.slice(0, count);
  let game = startLocal(lineup);
  for (let i = 0; i < 18; i++) {
    for (let j = 0; j < count; j++) game = play(game, lineup);
    expect(game.complete).toBe(true);
    expect(play(game, lineup)).toBe(game);
    if (i < 17) game = advanceLocal(game);
  }
  expect(game.rows).toHaveLength(18);
  expect(localTotals(game)).toEqual(lineup.map(() => -36));
});

test('Maxi has 90% power and Anna 80%, with corresponding flat-ground carry', () => {
  const flat = { ...hole, z: 400, height: () => 0 };
  const carry = (g) => simulate(flat, { ...defaults, pitch: 14, speedFactor: g.speed }).travel;
  expect(maxi.power).toBe(90);
  expect(anna.power).toBe(80);
  expect(carry(maxi) / carry(tom)).toBeCloseTo(0.9, 1);
  expect(carry(anna) / carry(tom)).toBeCloseTo(0.8, 1);
  expect(carry(anna)).toBeLessThan(carry(maxi));
});

test.each(golfers)('$name charges at the displayed power percentage', (g) => {
  expect(g.meter * 100).toBe(g.power);
  const peak = 1500 / g.meter;
  expect(playerCharge(peak - 1, g)).toBeLessThan(1500);
  expect(playerCharge(peak, g)).toBeCloseTo(1500);
});

test('Tom gets 200 ms of perfect timing before the normal one-second drift ramp', () => {
  expect(playerCharge(1699, tom)).toBe(1619);
  expect(playerCharge(1700, tom)).toBe(1620);
  expect(playerCharge(2700, tom)).toBe(2620);
  expect(playerCharge(1620)).toBe(1620);
});

test('Anna gets 12% only on perfect throws, even after recentering', () => {
  const lineup = [anna, tom];
  const game = startLocal(lineup);
  const settings = localStance(game, lineup, hole, { ...defaults, disc: 4 });
  const speed = (ms) => launch(hole, releaseThrow(settings, playerCharge(ms, anna)), tee).speed;
  const base = launch(hole, { ...settings, power: 0 }, tee).speed;
  expect(settings.disc).toBe(4);
  expect(speed(1900) - base).toBeCloseTo((speed(2100) - base) * 1.12);
  expect(localStance({ ...game, turn: 1 }, lineup, hole).perfectBonus).toBeUndefined();
});

test.each(golfers)('$name has the same stance and perks in solo and multiplayer', (golfer) => {
  const game = startLocal([golfer, anna]);
  for (const lie of [tee, { x: hole.x, z: hole.z - 20 }, { x: hole.x, z: hole.z - 5 }]) {
    game.players[0].lie = lie;
    const current = { disc: 4, style: 'RHFH' };
    const solo = golferStance(golfer, hole, lie, current);
    expect(localStance(game, [golfer, anna], hole, current)).toEqual({ ...solo, player: 0 });
    expect(solo.style === 'PUTT').toBe(hole.z - lie.z <= golfer.puttRange);
  }
});
