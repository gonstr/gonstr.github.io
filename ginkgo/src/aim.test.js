import { previewPlan, smoothAim } from './aim';
import { holes, simulate, tee } from './course';
import { golfers, localStance, startLocal } from './localRound';

test('the reference uses each golfer’s estimated carry at 80% with the selected disc', () => {
  const hole = holes[0];
  const game = startLocal(golfers);
  const distances = golfers.map((golfer, turn) => {
    const stance = localStance({ ...game, turn }, golfers, hole);
    const preview = simulate(hole, previewPlan(stance, true));
    expect(preview.travel).toBe(simulate(hole, { ...stance, power: 80 }).travel);
    const putter = simulate(hole, previewPlan({ ...stance, disc: 0 }, true));
    expect(putter.travel).not.toBe(preview.travel);
    return preview.travel;
  });
  expect(new Set(distances).size).toBe(golfers.length);
});

const plan = { player: 0, style: 'RHBH', power: 54, pitch: 10, aim: 179, lean: 6 };

test('only the idle non-putt preview uses 80% power', () => {
  expect(previewPlan(plan, true)).toEqual({ ...plan, power: 80, late: false });
  expect(previewPlan(plan, false)).toBe(plan);
  const putt = { ...plan, style: 'PUTT' };
  expect(previewPlan(putt, true)).toBe(putt);
});

test('spectator aim takes the short arc and follows the meter without blending players', () => {
  const next = { ...plan, aim: -179, pitch: 6, lean: -4, power: 90 };
  expect(smoothAim(plan, next, 0.5)).toMatchObject({ aim: 180, pitch: 8, lean: 1, power: 72 });
  expect(smoothAim(plan, next, 1)).toBe(next);
  expect(smoothAim({ ...plan, player: 1 }, next, 0.1)).toBe(next);
});
