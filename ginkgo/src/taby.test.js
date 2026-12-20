/** @jest-environment node */
import fs from 'fs';
import { Group, Vector3 } from 'three';
import { trailLog } from './pairMoments';
import { chooseThrow, partnerRound, holed } from './partner';
import { schoolyard } from './schoolyard';
import { buildTaby, surface, tabyTargets } from './taby';
import { center, ground, stance, tee, distance, simulate, defaults } from './course';
import { createPhysics, loadPhysics } from './physics';
import { groundMesh } from './landscape';

const file = fs.readFileSync(__dirname + '/taby.bin');
const holes = buildTaby(new Uint16Array(file.buffer, file.byteOffset, file.length / 2));
beforeAll(loadPhysics);

// Disc, hand, horizontal key presses (0.5°), change in pitch, charge.
// Play from the actual landing point, including the bounce and slide.
const lines = {
  1: [[4, 'RHBH', 0, 8, 65]],
  2: [[4, 'RHFH', 0, 9, 70]],
  3: [[4, 'RHBH', -5, 0, 95]],
  4: [[3, 'RHBH', 0, 10, 75]],
  5: [[0, 'RHFH', 0, 0, 70]],
  6: [[7, 'RHFH', 0, 6, 75]],
  7: [[7, 'RHBH', 0, 12, 75]],
  '8B': [
    [4, 'RHFH', 0, 10, 55],
    [3, 'RHBH', 0, 0, 85],
  ],
  9: [[3, 'RHFH', 0, -3, 90]],
  10: [[7, 'RHBH', 1, 4, 80]],
  11: [[3, 'RHFH', 0, 1, 75]],
  12: [[2, 'RHFH', 0, 6, 80]],
  13: [[7, 'RHBH', 0, 8, 70]],
  14: [
    [4, 'RHFH', 5, 1, 95],
    [2, 'RHBH', -14, 0, 80],
  ],
  15: [
    [4, 'RHBH', -32, 4, 75],
    [3, 'RHFH', 0, 0, 80],
  ],
  16: [[3, 'RHBH', -1, 3, 95]],
  17: [
    [2, 'RHFH', -9, 4, 95],
    [2, 'RHFH', 10, 3, 80],
  ],
  18: [[4, 'RHFH', 0, -2, 70]],
  '8A': [[2, 'RHBH', -6, 3, 85]],
};
test('Täby matches the signs with the updated island ninth and both eighth baskets', () => {
  expect(holes.map((h) => h.length)).toEqual([
    59, 56, 85, 63, 58, 54, 83, 105, 75, 83, 65, 85, 76, 141, 137, 95, 158, 50, 74,
  ]);
  expect(holes.slice(0, 18).reduce((a, h) => a + h.par, 0)).toEqual(58);
  expect(holes.filter((h) => h.par === 4).map((h) => h.n)).toEqual(['8B', '14', '15', '17']);
  expect(holes.map((h) => h.elevation[1])).toEqual([
    6, 8, -4, 0, -5, 9, -2, 12, -21, -4, -5, -2, 3, 1, 0, 3, 22, -3, 3,
  ]);
  for (const h of holes) {
    let length = 0;
    for (let i = 1; i <= 256; i++)
      length += Math.hypot(h.z / 256, center(h, (h.z * i) / 256) - center(h, (h.z * (i - 1)) / 256));
    expect(length).toBeCloseTo(h.length, 1);
    expect(ground(h, 0, 0)).toBe(0);
    expect(center(h, h.z)).toBeCloseTo(h.x);
  }
});
test('the tee ridge is exposed granite, the tunnel has soft ground and the island is grass', () => {
  expect(surface(holes[2], 0, 8)).toBe('rock');
  expect(surface(holes[3], 0, 8)).toBe('soil');
  expect(surface(holes[8], 0, 65)).toBe('grass');
  expect(surface(holes[10], 0, 74)).toBe('creek');
});
test('flat maximum carry peaks at moderate elevation across the bag', () => {
  const flat = { ...holes[0], height: () => 0, z: 400 };
  const carry = (disc) =>
    Math.max(
      ...[5, 9, 12, 14, 17, 19, 24, 28].map((pitch) => simulate(flat, { ...defaults, disc, pitch }).travel),
    );
  expect([0, 3, 6, 8].map((d) => Math.round(carry(d)))).toEqual([90, 105, 110, 122]);
});
test.each(holes)(
  'Täby $n plays through the marked gap to the chains',
  (h) => {
    const world = createPhysics(h, () => 0);
    const mesh = groundMesh(h);
    world.terrain(mesh);
    const play = (s, lie) => {
      world.start(s, lie);
      return world.advance(13, () => {});
    };
    try {
      let lie = tee;
      const shots = lines[h.n];
      for (const [disc, style, clicks, raise, power] of shots) {
        const s = stance(h, lie);
        const result = play(
          { ...s, style, disc, power, aim: s.aim + clicks / 2, pitch: s.pitch + raise },
          lie,
        );
        expect(['Fairway', 'Rough', 'rock hit']).toContain(result.result);
        expect(distance(result.end, h)).toBeLessThan(distance(lie, h));
        lie = result.end;
      }
      const putt = stance(h, lie);
      expect(putt.style).toBe('PUTT');
      expect(play(putt, lie).result).toBe('Chains!');
      expect(shots.length + 1).toBeLessThanOrEqual(h.par);
      // Each individually placed trunk has a solid collider, including the copse on 15.
      for (const tree of h.trees.filter((t) => t.gate)) {
        const origin = { x: tree.x, z: tree.z - 1.1 };
        const contacts = [];
        world.start({ ...defaults, disc: 3, aim: 0, pitch: 0 }, origin);
        world.advance(0.1, (c) => contacts.push(c));
        expect([h.n, tree.z, ...contacts]).toContain('trunk');
      }
    } finally {
      mesh.dispose();
      world.dispose();
    }
  },
  20000,
);

test('the two eighth targets share a tee, trees and terrain through the opening', () => {
  const long = holes[7],
    short = holes[18];
  expect(long.trees).toBe(short.trees);
  for (let z = 0; z < 36; z += 3) expect(ground(long, 1, z)).toBeCloseTo(ground(short, 1, z));
});
test('a centred uphill putt reaches the elevated second green', () => {
  const h = holes[1];
  const lie = { x: h.x + 6 * Math.sin((2 * Math.PI) / 3), z: h.z - 3 };
  const shot = simulate(h, stance(h, lie), lie);
  expect(distance(shot.points.at(-1), h)).toBeLessThan(0.45);
});

test('the sports district is shared by the opening and finishing holes', () => {
  for (const hole of [holes[0], holes[17]]) {
    const { lots, fields, road } = hole.district;
    expect(lots.map((lot) => lot.kind)).toEqual(
      expect.arrayContaining(['Täby Tennisklubb', 'Erikslundshallen']),
    );
    const pitch = fields.find((field) => field.width > 100);
    expect(surface(hole, pitch.x, pitch.z)).toBe('grass');
    expect(ground(hole, pitch.x + 10, pitch.z + 10)).toBeCloseTo(pitch.y);
    expect(hole.trees.some((t) => pitch.edge(t.x, t.z) < 0)).toBe(false);
    expect(hole.trees.some((t) => !t.gate && road(t.x, t.z))).toBe(false);
  }
  expect(holes[5].district.lots.some((lot) => lot.kind === 'school')).toBe(true);
});

test('low spruce boughs clear the throwing lane while the woods stay dense', () => {
  const trees = holes.flatMap((h) => h.trees).filter((t) => t.species === 'spruce');
  expect(trees.some((t) => !t.firstTier)).toBe(true);
  expect(trees.some((t) => t.gate && t.firstTier)).toBe(true);
  for (const h of holes) {
    for (const tree of h.keyTrees.filter((t) => t.species === 'spruce')) {
      expect(tree.canopyBase).toBeGreaterThanOrEqual(4.8);
      for (const b of h.branches.filter((b) => b.x === tree.x && b.z === tree.z))
        expect(b.y + b.dy - tree.base).toBeGreaterThanOrEqual(4.8);
    }
  }
});

test('both football pitches and the school courtyards have animated background players', () => {
  const [second, third, sixth] = [holes[1], holes[2], holes[5]];
  expect(second.district.fields.some((f) => f.width > 100)).toBe(true);
  expect(third.district.fields.some((f) => f.width < 80)).toBe(true);
  expect(third.district.yards.some((y) => Math.hypot(y.x - third.x, y.z - third.z) < 60)).toBe(true);
  expect(sixth.district.yards.some((y) => Math.hypot(y.x, y.z) < 45)).toBe(true);
  for (const hole of [second, third, sixth]) {
    const scene = new Group();
    const play = schoolyard(scene, hole);
    const batch = scene.getObjectByName('Erikslund playtime');
    const initial = batch.instanceMatrix.array.slice();
    play(2);
    expect(batch.instanceMatrix.array.every(Number.isFinite)).toBe(true);
    expect(batch.instanceMatrix.array.some((n, i) => n !== initial[i])).toBe(true);
    expect(batch.count).toBe(batch.instanceMatrix.count);
  }
});

test('the eighth trail has trees on the right past 8A and the crest stays open', () => {
  const hill = holes[7];
  const short = holes.find((h) => h.n === '8A');
  expect(short.trees).toBe(hill.trees);
  const edge = hill.trees.filter((t) => t.x > -6 && t.x < 8 && hill.district.road(t.x - 2, t.z));
  for (let z = 6; z < short.z + 10; z += 6) {
    expect(edge.some((t) => Math.abs(t.z - z) < 4)).toBe(true);
  }
  expect(hill.trees.filter((t) => t.z > 34 && t.x > 8 && t.x < 116)).toHaveLength(1);
});

test('the final walk follows the path', () => {
  expect(holes[17].district.parking).toBeTruthy();
  for (const [x, z] of holes[17].district.exitPath) expect(holes[17].district.road(x, z)).toBeTruthy();
});

test.each([...holes.slice(2, 7), ...holes.slice(8, 18)])(
  'partner can finish Täby $n with actual collisions',
  (hole) => {
    const world = createPhysics(hole, () => 0);
    const mesh = groundMesh(hole);
    world.terrain(mesh);
    const partner = partnerRound();
    try {
      if (hole.n === '4' || hole.n === '6') {
        const miss = chooseThrow(hole, partner, () => 0.5, hole.n);
        world.start(miss, tee);
        const landing = world.advance(13, () => {});
        expect(miss.trick).toBe(true);
        expect(landing.tree).toBeDefined();
        expect(landing.contact).toBe('trunk');
        expect(distance(tee, landing.points[landing.airCount])).toBeLessThan(13);
        expect(distance(hole, landing.end)).toBeGreaterThan(40);
      }
      while (!holed(partner.last) && partner.throws < 7) {
        const s = chooseThrow(hole, partner, () => 0.5);
        world.start(s, partner.last?.end || tee);
        partner.last = world.advance(13, () => {});
        if (hole.n === '3' && !partner.throws) {
          expect(s.style).toBe('LHBH');
          expect(s.lean).toBeGreaterThan(20);
          expect(partner.last.tree).toBeUndefined();
          const canopy = Math.max(...hole.trees.map((t) => t.base + t.height));
          expect(Math.max(...partner.last.points.map((p) => p.y))).toBeGreaterThan(canopy + 15);
          expect(distance(hole, partner.last.end)).toBeLessThan(5);
        }
        if (hole.n === '7' && !partner.throws) {
          const { x, z } = partner.last.end;
          const right = (x * hole.z - z * hole.x) / distance(hole, tee);
          expect(right).toBeGreaterThan(8);
          expect(right).toBeLessThan(16);
          expect(s.trick).toBeUndefined();
        }
        partner.throws++;
      }
      expect(holed(partner.last)).toBe(true);
      if (hole.n === '5') expect(partner.throws).toBe(1);
    } finally {
      world.dispose();
      mesh.dispose();
    }
  },
);

test('Tom can miss a wooded line and recover from the resulting lie', () => {
  const hole = holes[9];
  const world = createPhysics(hole, () => 0.5);
  const mesh = groundMesh(hole);
  world.terrain(mesh);
  try {
    // Centre, early and late releases. Keep the recovery throws on plan.
    for (const [roll, hit] of [
      [0.5, null],
      [0.1, 'branch'],
      [0.9, 'trunk'],
    ]) {
      const rolls = [0.1, roll, roll];
      const partner = partnerRound();
      while (!holed(partner.last) && partner.throws < 8) {
        const s = chooseThrow(hole, partner, () => rolls.shift() ?? 0.5);
        world.start(s, partner.last?.end || tee);
        partner.last = world.advance(13, () => {});
        if (!partner.throws) {
          if (hit) expect(partner.last.contact).toBe(hit);
          else expect(distance(partner.last.end, hole)).toBeLessThanOrEqual(18);
        }
        partner.throws++;
      }
      expect(holed(partner.last)).toBe(true);
    }
  } finally {
    world.dispose();
    mesh.dispose();
  }
}, 30000);

test.each(['14', '15'])('the log on %s sits beyond the path even without a partner', (n) => {
  const h = holes.find((hole) => hole.n === n);
  const scene = new Group();
  trailLog(scene, h);
  const log = scene.getObjectByName('trailLog');
  expect(log.visible).toBe(true);
  for (const offset of [-1.6, 0, 1.6]) {
    const { x, y, z } = log.localToWorld(new Vector3(offset, 0, 0));
    expect(h.district.road(x, -z, 0.5)).toBeNull();
    expect(Math.abs(y - ground(h, x, -z))).toBeLessThan(0.1);
    const crossesPath = Array.from({ length: 100 }, (_, i) => i / 100).some((t) =>
      h.district.road(h.x + t * (x - h.x), h.z + t * (-z - h.z)),
    );
    expect(crossesPath).toBe(true);
  }
});

test.each(['4', '6'])('David leaves at least a long putt on the replacement drive on %s', (n) => {
  const hole = holes.find((h) => h.n === n);
  const world = createPhysics(hole);
  const mesh = groundMesh(hole);
  world.terrain(mesh);
  try {
    for (const roll of [0.2, 0.5, 0.8]) {
      const plan = chooseThrow(hole, { ...partnerRound(), retry: true }, () => roll, 'used');
      world.start(plan, tee);
      const early = world.advance(0.1, () => {});
      expect(early.result).toBeUndefined();
      const result = world.advance(13, () => {});
      expect(result.points.slice(0, early.points.length)).toEqual(early.points);
      expect(holed(result)).toBe(false);
      expect(distance(hole, result.end)).toBeGreaterThanOrEqual(15);
    }
  } finally {
    world.dispose();
    mesh.dispose();
  }
});

test('room server uses the same 18 Täby baskets and pars as the client', () => {
  expect(tabyTargets()).toEqual(holes.slice(0, 18).map(({ x, z, par }) => ({ x, z, par })));
});
