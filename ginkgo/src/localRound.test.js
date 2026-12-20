import { switchStyle, releaseAngle } from './flightPath';
import { advanceLocal, golferStance, golfers, localStance, localTotals, playerCharge, playerRelease, playerTarget, recordLocal, startLocal, takeMulligan } from './localRound';
import { bag, bagRanges, defaults, holes, isPerfect, launch, releaseThrow, simulate, tee, timedPutt } from './course';

const [david, maxi, tom, anna, kevin] = golfers;
const hole = holes[0];
const standardArm = { speed: 1 };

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

test('David can keep a miss and spend two rethrows later without changing anyone else', () => {
  const lineup = [tom, david];
  let game = play(startLocal(lineup), lineup, 60);
  game = play(game, lineup, 20);
  expect(game.pending).toBeTruthy();
  game = recordLocal(game, lineup, hole, game.pending);
  expect(game.used).toBe(0);
  const before = game.players[0];
  game = takeMulligan(play(game, lineup, 23, 7));
  expect(game.players[1]).toMatchObject({ shots: 1, lie: { x: 0, z: 20 }, disc: 7 });
  expect(game.players[0]).toBe(before);
  expect(game.turn).toBe(1);
  expect(game.used).toBe(1);
  game = takeMulligan(play(game, lineup, 23));
  expect(game.used).toBe(2);
  game = play(game, lineup, 75);
  expect(game.pending).toBeFalsy();
  game = play(play(game, lineup), lineup);
  expect(advanceLocal(game).used).toBe(2);
});

test('Maxi gets the longer putt range and slower putting meter, Anna has normal late drift', () => {
  const lineup = [maxi, anna];
  const game = startLocal(lineup);
  game.players[0].lie = { x: 0, z: hole.z - 20 };
  expect(localStance(game, lineup, hole).style).toBe('PUTT');
  expect(playerTarget(maxi, 15, 320 * 1.36).x).toBeCloseTo(0);
  const shot = localStance({ ...game, turn: 1 }, lineup, hole);
  expect(shot.speedFactor).toBe(anna.speed);
  expect(releaseThrow(shot, 2620, () => 0).lean).toBe(-2);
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

test('Base power tracks flat-ground carry relative to the standard arm', () => {
  const flat = { ...hole, z: 400, height: () => 0 };
  const carry = (g) => simulate(flat, { ...defaults, pitch: 14, speedFactor: g.speed }).travel;
  expect(tom.power).toBe(95);
  expect(carry(tom) / carry(standardArm)).toBeCloseTo(0.95, 2);
  expect(david.power).toBe(110);
  expect(carry(david) / carry(standardArm)).toBeCloseTo(1.1, 1);
  expect(maxi.power).toBe(90);
  expect(anna.power).toBe(85);
  expect(carry(maxi) / carry(standardArm)).toBeCloseTo(0.9, 1);
  expect(carry(anna) / carry(standardArm)).toBeCloseTo(0.85, 2);
  expect(carry(anna)).toBeLessThan(carry(maxi));
});

test.each(golfers)('$name reaches full power at the displayed consistency timing', (g) => {
  const peak = 1500 * g.consistency / 100;
  expect(playerCharge(peak - 1, g)).toBeLessThan(1500);
  expect(playerCharge(peak, g)).toBeCloseTo(1500);
});

test('Tom gets 200 ms of perfect timing before the normal one-second drift ramp', () => {
  expect(playerCharge(1699, tom)).toBe(1619);
  expect(playerCharge(1700, tom)).toBe(1620);
  expect(playerCharge(2700, tom)).toBe(2620);
  expect(playerCharge(1620)).toBe(1620);
});

test('Anna gains glide only on perfect throws and keeps her normal launch speed', () => {
  const lineup = [anna, tom];
  const game = startLocal(lineup);
  const settings = localStance(game, lineup, hole, { ...defaults, disc: 4 });
  expect(anna.consistency).toBe(tom.consistency);
  const perfect = releaseThrow(settings, playerCharge(1500, anna));
  const normal = { ...perfect, forest: false };
  expect(launch(hole, perfect, tee).speed).toBe(launch(hole, normal, tee).speed);
  expect(simulate(hole, perfect).travel).toBeGreaterThan(simulate(hole, normal).travel);
  expect(launch(hole, { ...perfect, late: true }, tee).mold).toBe(bag[4]);
  expect(launch(hole, { ...perfect, power: 90 }, tee).mold).toBe(bag[4]);
  expect(localStance({ ...game, turn: 1 }, lineup, hole).forest).toBeFalsy();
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

test('bag ranges reflect each golfer’s launch speed across the full bag', () => {
  // Compare base speed alone. Anna’s perfect glide can close the gap to Maxi.
  const ranges = [anna, maxi, tom, david].map(({ speed }) => bagRanges({ speed }));
  expect(bagRanges()).toEqual(bagRanges(standardArm));
  for (const player of ranges) {
    expect(player).toHaveLength(bag.length);
    for (const [low, high] of player) {
      expect(low).toBeGreaterThan(0);
      expect(high).toBeGreaterThan(low);
    }
  }
  for (let i = 1; i < ranges.length; i++) {
    expect(ranges[i][6][0]).toBeGreaterThan(ranges[i - 1][6][0]);
    expect(ranges[i][6][1]).toBeGreaterThan(ranges[i - 1][6][1]);
  }
});

test('bag ranges include the golfer’s perfect release bonus only at the upper end', () => {
  const aurora = bag.findIndex((disc) => disc.name === 'Aurora');
  expect(bagRanges(standardArm)[aurora]).toEqual([90, 135]);
  expect(bagRanges(tom)[aurora]).toEqual([85, 130]);
  const [low, high] = bagRanges(anna)[aurora];
  const standard = bagRanges({ speed: anna.speed })[aurora];
  expect(low).toBe(standard[0]);
  expect(high).toBeGreaterThan(standard[1]);
});

test('David’s extra power applies only on perfect throws, including bag estimates', () => {
  const plan = golferStance(david, hole, tee);
  expect(plan.perfectBonus).toBe(10);
  const speed = (power, late, perfectBonus) => launch(hole, { ...plan, power, late, perfectBonus }, tee).speed;
  expect(speed(100, false, plan.perfectBonus)).toBeGreaterThan(speed(100, false));
  expect(speed(100, true, plan.perfectBonus)).toBe(speed(100, true));
  expect(speed(80, false, plan.perfectBonus)).toBe(speed(80, false));
  const [low, high] = bagRanges(david)[6];
  const standard = bagRanges({ speed: david.speed })[6];
  expect(low).toBe(standard[0]);
  expect(high).toBeGreaterThan(standard[1]);
});

test('Tom charges more slowly on approaches, keeping his perfect window and normal late drift', () => {
  expect(playerCharge(900, tom, 18)).toBe(900);
  expect(playerCharge(900, tom, 19)).toBe(750);
  expect(playerCharge(900, tom, 40)).toBe(750);
  expect(playerCharge(900, tom, 41)).toBe(900);
  expect(playerCharge(900, anna, 30)).toBe(900);
  expect(playerCharge(1800, tom, 30)).toBe(1500);
  expect(playerCharge(1999, tom, 30)).toBe(1619);
  expect(playerCharge(2000, tom, 30)).toBe(1620);
  const plan = golferStance(tom, hole, tee);
  expect(releaseThrow(plan, playerCharge(3000, tom, 30), () => 0).lean).toBe(-2);
});

test('Kevin has a longer putting range and more time than Maxi', () => {
  expect(kevin.power).toBe(105);
  expect(kevin.consistency).toBeGreaterThan(maxi.consistency);
  const lie = { x: hole.x, z: hole.z - 23 };
  expect(golferStance(kevin, hole, lie).style).toBe('PUTT');
  expect(golferStance(maxi, hole, lie).style).not.toBe('PUTT');
  expect(kevin.effects.edgeRisk).toBeLessThan(maxi.effects.edgeRisk);
  expect(playerTarget(kevin, 15, 300).x).toBeLessThan(playerTarget(maxi, 15, 300).x);
  const carry = (g) => simulate({ ...hole, z: 400, height: () => 0 },
    { ...defaults, pitch: 14, speedFactor: g.speed }).travel;
  expect(carry(kevin) / carry(standardArm)).toBeCloseTo(1.05, 2);
});

test('only Kevin’s opening drive can slip, even with perfect timing', () => {
  const plan = golferStance(kevin, hole, tee);
  const shot = (roll) => playerRelease(plan, 1500, kevin, 0, () => roll);
  expect(Array.from({ length: 100 }, (_, i) => shot(i / 100)).filter(s => s.slip)).toHaveLength(10);
  expect(isPerfect(shot(0.1))).toBe(true);
  expect(isPerfect(shot(0.099))).toBe(false);
  expect(shot(0).aim).toBeLessThan(plan.aim);
  expect(shot(0).lean).not.toBe(plan.lean);
  expect(shot(0).power).toBe(100);
  const noRoll = () => { throw new Error('unexpected slip roll'); };
  expect(playerRelease(plan, 1500, kevin, 1, noRoll).slip).toBeUndefined();
  expect(playerRelease(plan, 1500, tom, 0, noRoll).slip).toBeUndefined();
  expect(playerRelease({ ...plan, style: 'PUTT' }, 1500, kevin, 0, noRoll).slip).toBeUndefined();
  expect(playerRelease(plan, 2700, kevin, 0, () => 0.5)).toMatchObject({ late: true });
});

test('Paul leads the roster in distance, consistency and putting with no slip risk', () => {
  const paul = golfers.find(g => g.model === 'paul');
  expect(paul.power).toBe(120);
  for (const g of golfers.filter(g => g !== paul)) {
    for (const stat of ['power', 'speed', 'consistency', 'putting', 'puttRange'])
      expect(paul[stat]).toBeGreaterThan(g[stat]);
  }
  const carry = (g) => simulate({ ...hole, z: 400, height: () => 0 },
    { ...defaults, pitch: 14, speedFactor: g.speed }).travel;
  expect(carry(paul) / carry(standardArm)).toBeCloseTo(1.2, 2);
  const plan = golferStance(paul, hole, tee);
  expect(plan.edgeRisk).toBe(0);
  expect(plan.champLuck).toBe(0.8);
  const peak = 1500 * paul.consistency / 100;
  const release = (ms) => playerRelease(plan, playerCharge(peak + ms, paul), paul, 0, () => 0);
  expect(isPerfect(release(0))).toBe(true);
  expect(isPerfect(release(355))).toBe(true);
  expect(release(356).late).toBe(true);
  expect(release(0).slip).toBeUndefined();
});

test('David keeps his left hand through forehand selection, rethrows and putts', () => {
  const lineup = [david, tom];
  const game = startLocal(lineup);
  const back = localStance(game, lineup, hole);
  expect(back.style).toBe('LHBH');
  const fore = { ...back, style: switchStyle(back.style) };
  expect(fore.style).toBe('LHFH');
  expect(switchStyle(fore.style)).toBe('LHBH');
  const miss = recordLocal(game, lineup, hole, { settings: fore, end: { x: 0, z: 5 }, result: 'Fairway' });
  expect(localStance(takeMulligan(miss), lineup, hole).style).toBe('LHFH');
  const lie = { x: hole.x, z: hole.z - 4 };
  const putt = timedPutt(hole, lie, { x: 0, y: 0 }, david.puttRange, david.effects);
  expect(launch(hole, putt, lie).spin).toBe(-1);
  expect(golferStance(david, hole, tee, putt).style).toBe('LHBH');
  expect(golferStance(tom, hole, tee, fore).style).toBe('RHFH');
});

test.each([
  ['LHBH', 'RHFH', 12],
  ['LHFH', 'RHBH', -12],
])('%s has the turn, fade and hyzer sign of %s at equal speed', (style, equivalent, lean) => {
  const field = { ...hole, x: 0, z: 400, height: () => 0 };
  const plan = { ...golferStance(david, field, tee), style, disc: 6, pitch: 10, power: 90, aim: 0, lean };
  expect(releaseAngle(plan)).toBe(-12);
  expect(releaseAngle({ ...plan, lean: -lean })).toBe(12);
  const miss = releaseThrow({ ...plan, lean: 0 }, 2620, () => 0);
  expect(releaseAngle(miss)).toBe(-2);
  for (const bank of [0, lean, -lean]) {
    const left = simulate(field, { ...plan, lean: bank });
    const right = simulate(field, { ...plan, lean: bank, leftHanded: false, style: equivalent });
    expect(left.points).toEqual(right.points);
  }
});

test('Director’s Cut counts Kevin’s assisted drives across holes independently of David', () => {
  const lineup = [kevin, david];
  let game = startLocal(lineup);
  for (let n = 1; n <= 3; n++) {
    const settings = { ...localStance(game, lineup, hole), directorsView: true };
    game = recordLocal(game, lineup, hole, { settings, result: 'Chains!', end: hole });
    if (n <= 2) game = takeMulligan(play(game, lineup, 23));
    game = advanceLocal(play(game, lineup));
    expect(game.viewsUsed).toBe(n);
    expect(game.used).toBe(Math.min(n, 2));
  }
  expect(startLocal(lineup)).toMatchObject({ viewsUsed: 0, used: 0 });
});
