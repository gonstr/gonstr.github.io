import {
  bag,
  chargePower,
  launch,
  defaults,
  holes,
  simulate,
  stance,
  tee,
  putting,
  ground,
  center,
} from './course';

test('all nine layouts have distinct routes and playable tee shots', () => {
  expect(holes).toHaveLength(9);
  expect(new Set(holes.map((h) => h.par))).toEqual(new Set([3, 4, 5]));
  expect(new Set(holes.map((h) => [h.z, ...h.line].join(','))).size).toBe(9);
  for (const h of holes) {
    expect(simulate(h, stance(h, tee)).travel).toBeGreaterThan(20);
  }
});
test('straight holes, steep climbs and descents use the terrain shown on the card', () => {
  const straight = holes.filter((h) => h.line.every((x) => x === 0));
  expect(straight.map((h) => h.par)).toEqual([3, 4]);
  for (const h of holes) {
    expect(ground(h, 0, 0)).toBe(0);
    expect(ground(h, h.x, h.z)).toBeCloseTo(h.elevation.at(-1));
  }
  const valley = straight[1];
  const mid = { x: center(valley, valley.z / 2), z: valley.z / 2 };
  expect(ground(valley, mid.x, mid.z)).toBeLessThan(-9);
  expect(stance(valley, tee).pitch).toBeLessThan(0);
  expect(stance(valley, mid).pitch).toBeGreaterThan(10);
  expect(holes.filter((h) => h.elevation.at(-1) <= -20)).toHaveLength(2);
  expect(holes.filter((h) => h.elevation.at(-1) >= 9)).toHaveLength(3);
});
test('the bag controls flight and the throwing hand mirrors the bank', () => {
  expect(bag).toHaveLength(11);
  const shot = (opts) => simulate(holes[0], { ...defaults, ...opts });
  expect(shot({ disc: 8 }).travel).toBeGreaterThan(shot({ disc: 0 }).travel);
  expect(shot({ disc: 2 }).points[160].x).toBeGreaterThan(shot({ disc: 4 }).points[160].x);
  expect(shot({ lean: -14 }).points[95].x).toBeLessThan(0);
  expect(shot({ lean: 14 }).points[95].x).toBeGreaterThan(0);
  expect(shot({ style: 'RHFH' }).points[95].x).toBeCloseTo(-shot({ style: 'RHBH' }).points[95].x);
  expect(shot({ pitch: -10 }).travel).toBeLessThan(shot({ pitch: 4 }).travel);
});
// Use a common launch and compare angles rather than landing position:
// a turnover can still finish right after it has started fading left.
test.each(bag)('$name shows its rated turn and fade at 90% power', (mold) => {
  const level = { ...holes[0], z: 500, width: 500, elevation: [0, 0] };
  const { points } = simulate(level, { ...defaults, disc: bag.indexOf(mold), power: 90, pitch: 10 });
  const peak = Math.max(...points.map((p) => p.bank));
  const finish = -points.at(-1).bank;
  if (mold.turn === 0) expect(peak).toBe(0);
  else if (mold.turn === -1) {
    expect(peak).toBeGreaterThan(2);
    expect(peak).toBeLessThan(10);
  } else expect(peak).toBeGreaterThan(12);

  // Late bank bands in degrees for fade ratings 1 through 4.
  const bands = [0, 12, 25, 36, 50];
  expect(finish).toBeGreaterThan(bands[mold.fade - 1]);
  expect(finish).toBeLessThanOrEqual(bands[mold.fade]);
});

test('higher speed needs more power for turn, and glide extends carry at the same speed', () => {
  const level = { ...holes[0], z: 500, width: 500, elevation: [0, 0] };
  const flight = (name, power) =>
    simulate(level, { ...defaults, disc: bag.findIndex((d) => d.name === name), power, pitch: 10 });
  const turn = (name, power) => Math.max(...flight(name, power).points.map((p) => p.bank));
  expect(turn('Willow', 75)).toBeGreaterThan(turn('Swift', 75));
  expect(turn('Swift', 75)).toBeGreaterThan(turn('Aurora', 75));
  expect(turn('Aurora', 95)).toBeGreaterThan(turn('Aurora', 75));
  expect(flight('Grove', 90).travel).toBeGreaterThan(flight('Cairn', 90).travel);
});

test.each([
  ['Flint', 'Moss'],
  ['Cairn', 'Grove'],
])('%s holds the line early and fades harder than %s', (mold, neutral) => {
  const level = { ...holes[0], z: 500, width: 500, elevation: [0, 0] };
  const flight = (name, style = 'RHBH') =>
    simulate(level, { ...defaults, disc: bag.findIndex((d) => d.name === name), pitch: 10, style }).points;
  const backhand = flight(mold);
  const finish = backhand.at(-1).x;
  expect(Math.abs(backhand.find((p) => p.z >= 25).x)).toBeLessThan(1);
  expect(finish).toBeLessThan(flight(neutral).at(-1).x - 8);
  // Compare at the same instant before small terrain ripples affect landing time.
  const forehand = flight(mold, 'RHFH');
  const airborne = Math.min(backhand.length, forehand.length) - 2;
  expect(forehand[airborne].x).toBeCloseTo(-backhand[airborne].x);
});

test('putting automatically selects a straight stroke on every green', () => {
  for (const h of holes) {
    expect(putting(h, { x: h.x, z: h.z + 19 })).toBe(false);
    for (const z of [-13, 7]) {
      const lie = { x: h.x, z: h.z + z };
      const settings = stance(h, lie);
      expect(settings.style).toBe('PUTT');
      expect(bag[settings.disc].type).toBe('Putter');
      const end = simulate(h, settings, lie).points.at(-1);
      expect(end.x).toBeCloseTo(h.x);
      expect(end.z).toBeCloseTo(h.z, 0);
      expect(end.y - ground(h, h.x, h.z)).toBeGreaterThan(0.59);
    }
  }
});

test('moderate height maximizes carry and a steep spike trades distance for height', () => {
  const level = { ...holes[0], z: 500, width: 500, elevation: [0, 0] };
  const drive = (disc, pitch, lean = 0) => simulate(level, { ...defaults, disc, pitch, lean, power: 100 });
  for (const disc of [3, 6, 8, 9, 10]) {
    const carry = drive(disc, 15).travel;
    expect(carry).toBeGreaterThan(drive(disc, 5).travel);
    expect(carry).toBeGreaterThan(drive(disc, 32).travel + 15);
  }
  const peak = (shot) => Math.max(...shot.points.map((p) => p.y));
  const spike = drive(10, 32, -20);
  const hyzer = drive(10, 15, -20);
  expect(peak(spike)).toBeGreaterThan(peak(hyzer));
  expect(spike.travel).toBeLessThan(hyzer.travel - 20);
  expect(hyzer.travel).toBeLessThan(drive(10, 15).travel);
});

test('the perfect window lasts 120 ms and holding longer cancels', () => {
  expect(chargePower(750)).toBe(50);
  expect(chargePower(1499)).toBe(99);
  expect(chargePower(1500)).toBe(100);
  expect(chargePower(1619)).toBe(100);
  expect(chargePower(1620)).toBeNull();
  expect(chargePower(5000)).toBeNull();
});

test('only perfect throws gain 20% power, with no boost to putts', () => {
  const speed = (style, power) => launch(holes[0], { ...defaults, style, power }, tee).speed;
  for (const style of ['RHBH', 'RHFH']) {
    const base = speed(style, 0);
    const full = 2 * (speed(style, 50) - base);
    expect(speed(style, 99)).toBeCloseTo(base + 0.99 * full);
    expect(speed(style, 100)).toBeCloseTo(base + 1.2 * full);
  }
  expect(speed('PUTT', 100)).toBe(22);
});
