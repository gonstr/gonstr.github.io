/** @jest-environment node */
import { golfers } from './localRound';
import { PlaneGeometry } from 'three';
import { createPhysics, loadPhysics } from './physics';
import { puttSweep, puttTarget, timedPutt, aimPutt, defaults, distance, holes, simulate, stance, tee, ground } from './course';

beforeAll(async () => {
  await loadPhysics();
});
const empty = { ...holes[0], trees: [], branches: [] };
function play(h, s = defaults, origin = tee, setup = () => {}) {
  const physics = createPhysics(h);
  try {
    setup(physics);
    physics.start(s, origin);
    const contacts = [];
    const shot = physics.advance(13, (t) => contacts.push(t));
    return { shot, contacts };
  } finally {
    physics.dispose();
  }
}
test('trunk and branch colliders deflect the disc', () => {
  const trunk = { x: 0, z: 4, radius: 0.4, base: 0, height: 13 };
  // Put the branch directly across the free flight at the current tee height.
  const crossing = play(empty).shot.points.find((p) => p.z >= 4);
  const branch = { x: -1, z: crossing.z, y: crossing.y, dx: 2, dy: 0, dz: 0 };
  for (const [kind, h] of [
    ['trunk', { ...empty, trees: [trunk] }],
    ['branch', { ...empty, branches: [branch] }],
  ]) {
    const { shot, contacts } = play(h);
    expect(contacts).toContain(kind);
    expect(shot.points.some((p, i) => i > 0 && p.z < shot.points[i - 1].z)).toBe(true);
  }
});
test('brush slows the disc while rock reflects it', () => {
  const brush = play(empty, defaults, tee, (w) => w.shrub(0, 1.5, 4, 1.3));
  const rock = play(empty, defaults, tee, (w) => w.stone(0, 1.65, 4, 1));
  expect(brush.contacts).toContain('brush');
  expect(rock.contacts).toContain('rock');
  expect(brush.shot.points[48].z).toBeLessThan(play(empty).shot.points[48].z);
  expect(rock.shot.points[48].z).toBeLessThan(brush.shot.points[48].z);
});
test('the live engine catches a centered putt and lets a wide one miss', () => {
  const lie = { x: empty.x, z: empty.z - 10 };
  const putt = stance(empty, lie);
  expect(play(empty, putt, lie).shot.result).toBe('Chains!');
  expect(play(empty, { ...putt, aim: 20 }, lie).shot.result).not.toBe('Chains!');
});

test('every basket accepts the reference putt with its actual elevation and surrounding trees', () => {
  for (const h of holes) {
    const lie = { x: h.x, z: h.z - 7 };
    const { shot } = play(h, stance(h, lie), lie);
    expect([h.name, shot.result]).toEqual([h.name, 'Chains!']);
  }
});
test.each([-4, -10, -18])('a %i degree throw contacts turf and settles on its surface', (pitch) => {
  const terrain = new PlaneGeometry(100, 100, 70, 70);
  terrain.rotateX(-Math.PI / 2);
  const { shot, contacts } = play(empty, { ...defaults, pitch }, tee, (w) => w.terrain(terrain));
  expect(contacts).toContain('grass');
  expect(shot.end.y).toBeGreaterThan(0);
  expect(shot.end.y).toBeLessThan(0.12);
  terrain.dispose();
});

test.each(holes)('$name has a playable opening through the trees on its actual slopes', (h) => {
  const terrain = new PlaneGeometry(160, 160, 110, 110);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, 0, -60);
  const p = terrain.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, ground(h, p.getX(i), -p.getZ(i)));
  const { shot } = play(h, stance(h, tee), tee, (w) => w.terrain(terrain));
  terrain.dispose();
  expect(shot.travel).toBeGreaterThan(40);
  expect(shot.end.y).toBeGreaterThan(ground(h, shot.end.x, shot.end.z) - 0.25);
});

test('centered meter putts hold from tap-in to circle edge even with the worst roll', () => {
  const physics = createPhysics(empty, () => 0);
  try {
    for (const meters of [0.8, 1, 2, 2.5, 3, 5, 10, 14, 18, 21]) {
      const lie = { x: empty.x, z: empty.z - meters };
      physics.start(aimPutt(empty, lie, 0, 0, meters === 21 ? 21 : undefined), lie);
      expect([meters, physics.advance(13, () => {}).result]).toEqual([meters, 'Chains!']);
    }
  } finally {
    physics.dispose();
  }
});

test.each([-1, 1])('outer chain contact on side %i can stick or deflect onto the green', (side) => {
  const lie = { x: empty.x, z: empty.z - 10 };
  const putt = aimPutt(empty, lie, side * 0.5, 0);
  const terrain = new PlaneGeometry(16, 24, 16, 24);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, ground(empty, empty.x, empty.z), -empty.z);
  let roll = 0.99;
  const physics = createPhysics(empty, () => roll);
  try {
    physics.terrain(terrain);
    physics.start(putt, lie);
    expect(physics.advance(13, () => {}).result).toBe('Chains!');
    roll = 0;
    physics.start(putt, lie);
    const sounds = [];
    const miss = physics.advance(13, (event) => sounds.push(event));
    expect(miss.result).toBe('Chain out');
    expect(sounds.filter((s) => s === 'chain-out')).toHaveLength(1);
    expect(miss.end.x * side).toBeGreaterThan(0.47);
    expect(distance(miss.end, empty)).toBeLessThan(5);
    physics.start(aimPutt(empty, miss.end, 0, 0), miss.end);
    expect(physics.advance(13, () => {}).result).toBe('Chains!');
  } finally {
    physics.dispose();
    terrain.dispose();
  }
});
test('large errors on either putting axis miss the chains', () => {
  const lie = { x: empty.x, z: empty.z - 15 };
  for (const [x, y] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    expect(play(empty, aimPutt(empty, lie, x, y), lie).shot.result).not.toBe('Chains!');
  }
});

test('single sweep puts both axes on centre together and tightens with distance', () => {
  const world = createPhysics(empty, () => 0);
  try {
    for (const d of [2, 5, 10, 15, 18]) {
      const lie = { x: empty.x, z: empty.z - d };
      const crossing = puttSweep(d) / 2;
      const release = (ms) => {
        const point = puttTarget(d, crossing + ms);
        world.start(timedPutt(empty, lie, point), lie);
        return world.advance(13, () => {}).result;
      };
      expect(release(0)).toBe('Chains!');
      if (d >= 10) expect(release(125)).not.toBe('Chains!');
      if (d === 2) expect(release(125)).toBe('Chains!');
    }
    expect(puttTarget(5, 0).radius).toBeGreaterThan(puttTarget(12, 0).radius);
  } finally {
    world.dispose();
  }
});
test('a slightly off-centre putt can spit out, while the middle stays safe', () => {
  const lie = { x: empty.x, z: empty.z - 10 };
  const world = createPhysics(empty, () => 0.09);
  const terrain = new PlaneGeometry(16, 24, 16, 24);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, ground(empty, empty.x, empty.z), -empty.z);
  world.terrain(terrain);
  try {
    world.start(aimPutt(empty, lie, 0.3, 0), lie);
    expect(world.advance(13, () => {}).result).toBe('Chain out');
    const maxi = golfers.find((g) => g.name === 'Maxi');
    world.start(aimPutt(empty, lie, 0.3, 0, maxi.puttRange, maxi.effects), lie);
    expect(world.advance(13, () => {}).result).toBe('Chains!');
    world.start(aimPutt(empty, lie, 0.08, 0), lie);
    expect(world.advance(13, () => {}).result).toBe('Chains!');
  } finally {
    world.dispose();
    terrain.dispose();
  }
});

test.each([2, 6, 8])('straddles around a trunk %s metres ahead without shortening the putt', (ahead) => {
  const lie = { x: empty.x, z: empty.z - 10 };
  const trunk = { x: lie.x, z: lie.z + ahead, base: ground(empty, lie.x, lie.z), radius: 0.28, height: 12 };
  const h = { ...empty, trees: [trunk] };
  expect(stance(empty, lie).straddle).toBeUndefined();
  const shot = timedPutt(h, lie, { x: 0, y: 0 });
  expect(shot.straddle).toEqual(stance(h, lie).straddle);
  expect(distance(h, shot.straddle)).toBeCloseTo(10);
  const result = play(h, shot, lie).shot;
  expect(result.tree).toBeUndefined();
  expect(result.result).toBe('Chains!');
});

test('a low branch triggers relief but an overhead branch leaves the putt unchanged', () => {
  const lie = { x: empty.x, z: empty.z - 10 };
  const branch = {
    x: lie.x - 0.45,
    y: ground(empty, lie.x, lie.z) + 1.4,
    z: lie.z + 4,
    dx: 0.9,
    dy: 0,
    dz: 0,
  };
  const h = { ...empty, branches: [branch] };
  const shot = stance(h, lie);
  expect(shot.straddle).toBeDefined();
  expect(play(h, shot, lie).shot.result).toBe('Chains!');
  const through = timedPutt(h, lie, { x: 0, y: 0 }, 18, { forest: true });
  expect(through.straddle).toBeUndefined();
  expect(play(h, through, lie).shot.result).toBe('Chains!');
  expect(stance({ ...h, branches: [{ ...branch, y: branch.y + 3 }] }, lie).straddle).toBeUndefined();
});

test.each([0, -0.25, -0.55])('a missed long putt settles near the green on grade %s', (grade) => {
  const h = { ...empty, x: 0, z: 20, elevation: [0, 0, 0] };
  const terrain = new PlaneGeometry(32, 80, 16, 80);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, 0, -h.z);
  const p = terrain.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, grade * Math.max(0, -p.getZ(i) - h.z));
  try {
    for (const meters of [10, 18]) {
      const lie = { x: 0, z: h.z - meters };
      const wide = aimPutt(h, lie, 1.1, 0.52);
      const { shot, contacts } = play(h, wide, lie, (world) => world.terrain(terrain));
      expect(contacts).toContain('grass');
      expect(shot.end.z).toBeGreaterThan(h.z);
      expect(distance(shot.end, h)).toBeLessThan(grade === 0 ? 8 : 15);
    }
  } finally {
    terrain.dispose();
  }
});

test('network playback preserves the flight, sounds and exact landing across browsers', () => {
  const world = createPhysics(empty);
  try {
    const lie = { x: empty.x, z: empty.z - 10 };
    const flight = world.record({ ...stance(empty, lie), player: 1 }, lie);
    const wire = JSON.parse(JSON.stringify(flight));
    expect(wire.shot.result).toBe('Chains!');
    expect(wire.shot.points.length).toBeGreaterThan(2);
    world.replay(wire);
    const sounds = [];
    expect(world.advance(0, (s) => sounds.push(s)).points).toHaveLength(1);
    const result = world.advance(13, (s) => sounds.push(s));
    expect(result.end).toEqual(wire.shot.end);
    expect(result.settings.player).toBe(1);
    expect(sounds).toEqual(flight.sounds.map((s) => s.event));
  } finally {
    world.dispose();
  }
});

test('forest throws pass through branches and crowns at full speed but still hit trunks', () => {
  const settings = { ...defaults, forest: true };
  const clear = play(empty, settings).shot;
  const crossing = clear.points.find((p) => p.z >= 4);
  const branch = { x: -1, z: crossing.z, y: crossing.y, dx: 2, dy: 0, dz: 0 };
  const tree = { species: 'pine', x: 1, z: 6, radius: 0.25, base: 0, height: 9, crown: 3, canopyBase: 1 };
  const wood = { ...empty, branches: [branch], trees: [tree] };
  const world = createPhysics(wood);
  try {
    const through = world.record(settings, tee).shot;
    expect(through.points[60]).toEqual(clear.points[60]);
    expect(through.contact).toBeUndefined();
    expect(world.record(defaults, tee).shot.tree).toBeDefined();
  } finally {
    world.dispose();
  }
  expect(play({ ...empty, trees: [{ ...tree, x: 0 }] }, settings).contacts).toContain('trunk');
});

function groundTravel(grade, path, effects) {
  const h = {
    ...empty, x: 0, z: 150, n: '9',
    height: (x, z) => grade * Math.max(0, z - 15),
    district: { lots: [], lamps: [], road: () => path, inYard: () => false, fields: [] },
  };
  const terrain = new PlaneGeometry(80, 180, 40, 90);
  terrain.rotateX(-Math.PI / 2);
  terrain.translate(0, 0, -80);
  const p = terrain.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, h.height(p.getX(i), -p.getZ(i)));
  try {
    const { shot } = play(h, { ...defaults, power: 65, ...effects }, tee, (w) => w.terrain(terrain));
    return distance(shot.points[shot.airCount], shot.end);
  } finally {
    terrain.dispose();
  }
}

test('David skips farther on hard ground', () => {
  const [david] = golfers;
  const level = groundTravel(0, false);
  expect(Math.abs(groundTravel(0, false, david.effects) - level)).toBeLessThan(0.2);
  expect(groundTravel(0, true, david.effects)).toBeGreaterThan(groundTravel(0, true));
});

test('Anna alone rolls less downhill and has normal landings on flat ground', () => {
  const [, , tom, anna] = golfers;
  const level = groundTravel(0, false);
  expect(Math.abs(groundTravel(0, false, anna.effects) - level)).toBeLessThan(0.2);
  const downhill = groundTravel(-0.1, false);
  expect(Math.abs(groundTravel(-0.1, false, tom.effects) - downhill)).toBeLessThan(0.2);
  expect(groundTravel(-0.1, false, anna.effects)).toBeLessThan(downhill);
});

test('the live disc and aim guide agree in a crosswind', () => {
  const windy = { ...empty, wind: { x: -3, z: 1 } };
  const settings = { ...defaults, pitch: 10, lean: -15 };
  const actual = play(windy, settings).shot.points;
  const guide = simulate(windy, settings).points;
  const calm = simulate(empty, settings).points;
  expect(Math.abs(guide[90].x - calm[90].x)).toBeGreaterThan(0.2);
  // The guide stores every other physics step.
  for (const key of ['x', 'y', 'z']) expect(actual[180][key]).toBeCloseTo(guide[90][key], 1);
});

test.each([-1, 1])('Champ Luck redirects a tree kick toward the fairway on side %i', (side) => {
  const paul = golfers.find(g => g.model === 'paul');
  const lie = { x: 7 * side, z: 0 };
  const tree = { x: 6.84 * side, z: 5, radius: 0.4, base: 0, height: 12 };
  const hole = { ...empty, height: () => 0, route: () => 0, trees: [tree] };
  let roll = 0.8;
  const world = createPhysics(hole, () => roll);
  try {
    const shot = { ...defaults, speedFactor: paul.speed, ...paul.effects };
    const playShot = () => world.record(shot, lie).shot;
    const normal = playShot();
    roll = 0.79;
    const lucky = playShot();
    expect(normal.tree).toBeDefined();
    expect(normal.champLuck).toBeUndefined();
    expect(lucky.champLuck).toBe(true);
    expect(lucky.treeDistance).toBeCloseTo(normal.treeDistance);
    const frame = normal.airCount + 30;
    expect(Math.abs(lucky.points[frame].x)).toBeLessThan(Math.abs(normal.points[frame].x));
    expect(side * lucky.points[frame].x).toBeLessThan(7);
  } finally {
    world.dispose();
  }
});

test('Paul can sink a centered putt at his full 25 metre range', () => {
  const paul = golfers.find(g => g.model === 'paul');
  const h = { ...empty, x: 0, z: 25, height: () => 0 };
  const shot = timedPutt(h, tee, { x: 0, y: 0 }, paul.puttRange, paul.effects);
  expect(shot.style).toBe('PUTT');
  expect(play(h, shot).shot.result).toBe('Chains!');
});

test.each([['LHBH', 'RHFH'], ['LHFH', 'RHBH']])('%s matches %s in live flight and spin', (style, equivalent) => {
  const plan = { ...defaults, lean: 8, pitch: 12 };
  const left = play(empty, { ...plan, style, leftHanded: true }).shot;
  const right = play(empty, { ...plan, style: equivalent }).shot;
  for (const step of [1, 60, 120]) expect(left.points[step]).toEqual(right.points[step]);
});
