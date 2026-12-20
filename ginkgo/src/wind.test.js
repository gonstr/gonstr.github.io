import { air, defaults, launch, simulate, stance, tee, timedPutt } from './course';
import { golfers, golferStance } from './localRound';
import { windLabel, withWind } from './wind';

const field = { x: 0, z: 400, height: () => 0, route: () => 0, trees: [] };
const kevin = golfers.find(g => g.name === 'Kevin');
const drive = { ...defaults, disc: 8, pitch: 10 };
const fly = (x, z, settings = drive) => simulate({ ...field, wind: { x, z } }, settings);

test('forecast stays fixed through retries and rotates with the aim', () => {
  const course = Array.from({ length: 9 }, () => field);
  const weather = course.map(withWind);
  expect(weather).toEqual(course.map(withWind));
  expect(weather[0].wind).not.toEqual(weather[1].wind);
  expect(field.wind).toBeUndefined();
  const wind = { x: 3, z: 0 };
  expect(windLabel(wind, 0)).toMatch(/→.*3.0 m\/s/);
  expect(windLabel(wind, 90)).toContain('Tailwind');
  expect(windLabel(wind, -90)).toContain('Headwind');
  expect(windLabel(wind, 180)).toContain('←');
  expect(fly(0, 0)).toEqual(simulate(field, drive));
});

test.each(['RHBH', 'RHFH'])('headwind adds turn and tailwind adds carry for %s', style => {
  const [head, calm, tail] = [-3, 0, 3].map(z => fly(0, z, { ...drive, style }));
  const turn = ({ points }) => Math.max(...points.map(p => p.bank * (style === 'RHBH' ? 1 : -1)));
  expect(turn(head)).toBeGreaterThan(turn(calm));
  expect(turn(tail)).toBeLessThan(turn(calm));
  expect(head.travel).toBeLessThan(calm.travel);
  expect(tail.travel).toBeGreaterThan(calm.travel);
});

test.each([-1, 1])('crosswind %i carries a flat disc, lifts the underside and presses down on top', side => {
  const shot = { ...drive, disc: 3 };
  const drift = fly(side * 3, 0, shot).points.at(-1).x - fly(0, 0, shot).points.at(-1).x;
  expect(side * drift).toBeGreaterThan(1);
  for (const exposure of [-1, 1]) {
    const banked = { ...shot, lean: side * exposure * 20 };
    const height = (x) => fly(x, 0, banked).points[100].y;
    expect(exposure * (height(side * 3) - height(0))).toBeGreaterThan(0.2);
  }
});

test('Wind Read halves the effective wind on both drives and timed putts', () => {
  const wind = { x: 3, z: -2 };
  for (const z of [400, 18]) {
    const hole = { ...field, z, wind };
    const shot = z === 400 ? golferStance(kevin, hole, tee)
      : timedPutt(hole, tee, { x: 0, y: 0 }, kevin.puttRange, kevin.effects);
    const flight = launch(hole, shot, tee);
    expect(flight.windX).toBe(1.5);
    expect(flight.windZ).toBe(-1);
    expect(simulate(hole, shot)).toEqual(flyOnHalfWind(hole, shot));
    const other = launch(hole, stance(hole, tee), tee);
    expect(other.windX).toBe(3);
  }
  function flyOnHalfWind(hole, shot) {
    return simulate({ ...hole, wind: { x: 1.5, z: -1 } }, { ...shot, windFactor: 1 });
  }
});

test('putts rise into a headwind, drop with a tailwind and drift downwind', () => {
  const hole = { ...field, z: 15 };
  const shot = stance(hole, tee);
  const acceleration = (x, z) => {
    const f = launch({ ...hole, wind: { x, z } }, shot, tee);
    return air(f, f.velocity, 0);
  };
  expect(acceleration(0, -3).y).toBeGreaterThan(acceleration(0, 0).y);
  expect(acceleration(0, 3).y).toBeLessThan(acceleration(0, 0).y);
  expect(acceleration(3, 0).x).toBeGreaterThan(0);
  expect(acceleration(-3, 0).x).toBeLessThan(0);
});
