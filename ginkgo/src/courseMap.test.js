/** @jest-environment node */
import fs from 'fs';
import { ground, center, holes, tee, stance } from './course';
import { makeAtlas, playCourse, editedItems, terrainModel } from './courseMap';
import { courseTargets } from './courseFrames';
import { validCourseFile } from './courseFile';
import { surface, tabyTargets } from './taby';
import { groundMesh } from './landscape';
import { loadPhysics, createPhysics } from './physics';
const file = fs.readFileSync(__dirname + '/taby.bin');
const atlas = makeAtlas('taby', new Uint16Array(file.buffer, file.byteOffset, file.length / 2));
const course = playCourse(atlas, {});
const edit = (id, patch) => {
  const { kind, hole, x, y } = atlas.items.get(id);
  return { kind, hole, x, y, ...patch };
};

test('all Täby markers and the shared eighth tee project into each local frame', () => {
  for (const h of course) {
    expect(h.markers).toHaveLength(19);
    expect(h.courseMap).toBe(course[0].courseMap);
    expect(h.worldForest).toBe(course[0].worldForest);
    expect(h.trees.length).toBeLessThan(h.worldForest.trees.length);
    expect(ground(h, 0, 0)).toBeCloseTo(0);
    const pin = h.markers.find((m) => m.id === h.n).target;
    expect(pin.x).toBeCloseTo(h.x);
    expect(pin.z).toBeCloseTo(h.z);
    expect(center(h, h.z)).toBeCloseTo(h.x);
    expect(h.trees.every((t) => Number.isFinite(t.base))).toBe(true);
  }
  expect(course[7].frame.origin).toEqual(course[18].frame.origin);
});

test('a moved tee, raised terrain, trunk, rock and basket agree in adjacent holes and online', () => {
  const f = course[5].frame;
  const p = f.world(2, 22);
  const changes = {
    'tee:6': edit('tee:6', f.world(1, -2)),
    'basket:6': edit('basket:6', f.world(8, 58)),
    'tree:6:test': { kind: 'tree', hole: '6', ...p, r: 0.25, height: 13, species: 'pine' },
    'rock:6:test': { kind: 'rock', hole: '6', ...p, r: 2 },
    'ledge:6:test': { kind: 'ledge', hole: '6', ...p, r: 5, ry: 4, angle: 0, height: 2 },
  };
  const data = { version: 1, course: 'taby', changes };
  expect(validCourseFile(data, 'taby')).toBe(true);
  const updated = playCourse(atlas, changes),
    h = updated[5];
  const target = courseTargets(tabyTargets(true), data)[5];
  expect(target.x).toBeCloseTo(7);
  expect(target.z).toBeCloseTo(60);
  expect(h.x).toBeCloseTo(target.x);
  expect(h.z).toBeCloseTo(target.z);
  expect(center(h, h.z)).toBeCloseTo(h.x);
  for (const near of [h, updated[6]]) {
    const tree = near.trees.find((t) => t.objectId === 'tree:6:test');
    expect(tree.base).toBeCloseTo(ground(near, tree.x, tree.z));
    expect(near.branches.some((b) => b.x === tree.x && b.z === tree.z)).toBe(true);
    expect(near.stones.some((s) => s.x === tree.x && s.z === tree.z)).toBe(true);
    expect(surface(near, tree.x, tree.z)).toBe('rock');
    expect(tree.base + near.originHeight).toBeCloseTo(ground(course[5], 2, 22) + course[5].originHeight + 2);
  }
  expect(atlas.items.has('tree:6:test')).toBe(false);
});

test('Homeward keeps its original routes and moves branches with trees', () => {
  const home = makeAtlas('homeward'),
    t = home.items.get('tree:1:0');
  const data = { 'tree:1:0': { x: t.x + 2, y: t.y - 1 }, 'tree:1:1': null };
  const h = playCourse(home, data)[0];
  expect(h.trees).toHaveLength(holes[0].trees.length - 1);
  expect(h.trees[0].x).toBeCloseTo(holes[0].trees[0].x + 2);
  expect(h.branches[0].x).toEqual(h.trees[0].x);
  expect(h.branches[0].z).toEqual(h.trees[0].z);
  expect(h.stones.length).toBeGreaterThan(0);
  expect(h.x).toBe(holes[0].x);
  expect(h.z).toBe(holes[0].z);
  expect(h.length).toBe(holes[0].length);
});

test('editing an area with overlapping elevation brushes can be undone', () => {
  const p = course[2].frame.world(3, 20);
  const hill = { kind: 'hill', hole: '3', ...p, r: 10, ry: 10, angle: 0, height: 2 };
  const model = terrainModel(
    atlas,
    editedItems(atlas, { 'hill:3:a': hill, 'hill:3:b': { ...hill, height: -1 } })
  );
  const original = terrainModel(atlas, atlas.items);
  expect(model.elevation(p.x, p.y)).toBeCloseTo(original.elevation(p.x, p.y) + 1);
  expect(model.elevation(p.x + 12, p.y)).toBeCloseTo(original.elevation(p.x + 12, p.y));
  expect(validCourseFile({ version: 1, course: 'taby', changes: { 'tee:1': null } }, 'taby')).toBe(false);
});

test('a freshly placed trunk blocks a live throw and leaves the source untouched', async () => {
  await loadPhysics();
  const h = course[0],
    plan = stance(h, tee),
    yaw = (plan.aim * Math.PI) / 180;
  const added = playCourse(atlas, {
    'tree:1:test': {
      kind: 'tree',
      hole: '1',
      ...h.frame.world(4 * Math.sin(yaw), 4 * Math.cos(yaw)),
      height: 16,
      r: 0.6,
      species: 'pine',
    },
  })[0];
  const world = createPhysics(added),
    mesh = groundMesh(added);
  try {
    world.terrain(mesh);
    expect(world.record(plan, tee).shot.treeDistance).toBeLessThan(5);
  } finally {
    world.dispose();
    mesh.dispose();
  }
});

test('3D editing uses the playable trees, branch owners, stones and pins of just the selected hole', () => {
  for (const [layout, id] of [
    [atlas, '6'],
    [makeAtlas('homeward'), '2'],
  ]) {
    const round = playCourse(layout, {});
    const view = playCourse(layout, {}, id);
    expect(view).toHaveLength(1);
    const [h] = view;
    const played = round.find((a) => a.frame.id === id);
    expect(h.worldForest).toBeFalsy();
    expect(h.markers).toEqual(played.markers);
    expect(h.trees.map((t) => t.objectId)).toEqual(played.trees.map((t) => t.objectId));
    expect(h.stones).toEqual(played.stones);
    for (const tree of h.trees) expect(layout.items.get(tree.objectId).kind).toBe('tree');
    expect(h.branches.every((b) => layout.items.get(b.objectId)?.kind === 'tree')).toBe(true);
    expect(h.stones.every((b) => layout.items.get(b.objectId)?.kind === 'rock')).toBe(true);
  }
});
