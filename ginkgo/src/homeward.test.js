import { Group, Vector3, PerspectiveCamera } from 'three';
import { createGolfer } from './golfer';
import { homeward } from './homeward';
import { holes, ground } from './course';

function group(parent, x = 0, y = 0, z = 0) {
  const node = new Group();
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

function createVisitors(basket) {
  return homeward(
    basket,
    group,
    (parent, shape, color, x, y, z) => group(parent, x, y, z),
    {},
    () => 0,
  );
}

test.each([
  [0, 8],
  [8, 0],
  [0, -8],
  [-6, -5],
])('the walk from (%i,%i) ends on the seat facing the camera', (x, z) => {
  const scene = new Group();
  const h = holes.at(-1);
  const basket = group(scene, h.x, ground(h, h.x, h.z), -h.z);
  const pose = createGolfer(scene, group);
  const visitors = createVisitors(basket);
  pose.root.position.copy(basket.position).add(new Vector3(x, 0, z));
  const play = visitors.sequence(pose);
  const camera = new PerspectiveCamera(48, 1.65, 0.05, 920);
  const target = new Vector3();
  const bench = scene.getObjectByName('bench');
  play(0, 0, camera, target);
  const start = bench.worldToLocal(pose.root.position.clone());
  expect(start.x).toBeCloseTo(2.65);
  expect(start.z).toBeCloseTo(0.85);
  const fixedPosition = camera.position.clone();
  const fixedTarget = target.clone();
  for (let time = 0; time < 8; time += 0.125) {
    play(time, time, camera, target);
    expect(camera.position.equals(fixedPosition)).toBe(true);
    expect(target.equals(fixedTarget)).toBe(true);
    expect(pose.root.position.distanceTo(basket.position)).toBeGreaterThan(0.8);
  }
  expect(play(8, 8, camera, target)).toBe(true);
  const local = (name) => bench.worldToLocal(scene.getObjectByName(name).getWorldPosition(new Vector3()));
  expect(local('pelvis').y).toBeCloseTo(0.611);
  expect(local('ankle1').y).toBeCloseTo(0.088);
  expect(local('ankle1').z).toBeGreaterThan(local('pelvis').z + 0.4);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  const horse = scene.getObjectByName('horse');
  expect(bench.position.x).toBeGreaterThan(9);
  expect(bench.getWorldDirection(new Vector3()).x).toBeLessThan(-0.9);
  expect(horse.position.x).toBeGreaterThan(bench.position.x + 3);
  expect(bench.worldToLocal(scene.getObjectByName('pelvis').getWorldPosition(new Vector3())).x).toBeCloseTo(
    0.27,
  );
  for (const point of [
    bench.localToWorld(new Vector3(0.27, 1.3, 0.07)),
    bench.localToWorld(new Vector3(-0.265, 1.3, 0)),
    horse.localToWorld(new Vector3(-1.5, 0.2, 0)),
    horse.localToWorld(new Vector3(1.2, 1, 0)),
  ]) {
    const screen = point.project(camera);
    expect(Math.abs(screen.x)).toBeLessThan(1);
    expect(Math.abs(screen.y)).toBeLessThan(1);
  }
});

test('both hind legs compress, push off and fold back into the lap', () => {
  const scene = new Group();
  const visitors = createVisitors(scene);
  for (const side of [-1, 1]) {
    const hip = scene.getObjectByName('hindHip' + side);
    const paw = scene.getObjectByName('hindPaw' + side);
    function reach(time) {
      visitors.idle(0, time);
      return hip.getWorldPosition(new Vector3()).distanceTo(paw.getWorldPosition(new Vector3()));
    }
    const rest = reach(0);
    expect(reach(1.83)).toBeLessThan(rest);
    expect(reach(2.02)).toBeGreaterThan(rest + 0.06);
    expect(reach(2.44)).toBeLessThan(rest);
    expect(reach(4)).toBeCloseTo(rest);
  }
});
