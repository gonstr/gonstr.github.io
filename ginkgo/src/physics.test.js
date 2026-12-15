/** @jest-environment node */
import { PlaneGeometry } from 'three';
import { createPhysics, loadPhysics } from './physics';
import { defaults, holes, stance, tee, ground } from './course';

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
