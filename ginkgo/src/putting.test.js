import { holes, puttRhythm, puttSweep, puttTarget, timedPutt } from './course';
import { golfers, playerTarget } from './localRound';

test('short putts keep the original pace, starting position and release sensitivity', () => {
  const hole = holes[0];
  for (const d of [1, 3, 5]) {
    expect(puttRhythm(d, () => 1)).toEqual({ offset: 0, tempo: 1 });
    expect(puttTarget(d, 0).x).toBe(-1);
    const lie = { x: hole.x, z: hole.z - d };
    const centre = timedPutt(hole, lie, { x: 0, y: 0 });
    const miss = timedPutt(hole, lie, { x: 0.5, y: 0 });
    expect(miss.aim - centre.aim).toBeCloseTo(1.8 * (1 + 0.58 * (d - 1) / 5));
  }
});

test('distance tightens the target, quickens the sweep and increases the cost of a miss', () => {
  const hole = holes[0];
  let previous = { radius: 1, sweep: Infinity, miss: 0 };
  for (const d of [5, 8, 10, 12, 15, 18, 21]) {
    const lie = { x: hole.x, z: hole.z - d };
    const radius = puttTarget(d, 0).radius;
    const sweep = puttSweep(d);
    const miss = timedPutt(hole, lie, { x: 0.1, y: 0 }, 21).aim;
    expect(radius).toBeLessThan(previous.radius);
    expect(sweep).toBeLessThan(previous.sweep);
    if (d <= 18) expect(miss).toBeGreaterThan(previous.miss);
    previous = { radius, sweep, miss };
  }
});

test('both rhythm extremes cross dead centre repeatedly, with extra time for Maxi', () => {
  const [, maxi, tom] = golfers;
  const fast = puttRhythm(18, () => 1);
  const slow = puttRhythm(18, () => 0);
  expect(fast.offset).not.toBe(slow.offset);
  expect(fast.tempo).toBeGreaterThan(slow.tempo);
  for (const rhythm of [fast, slow]) {
    for (const golfer of [tom, maxi]) {
      for (const pass of [0, 1, 2]) {
        const ms = (pass + 0.5 - rhythm.offset) * puttSweep(18) * golfer.putting / rhythm.tempo;
        const point = playerTarget(golfer, 18, ms, rhythm);
        expect(point.x).toBeCloseTo(0);
        expect(point.y).toBeCloseTo(0);
      }
    }
  }
});
