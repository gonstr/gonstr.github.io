import { Group, Vector3 } from 'three';
import { createGolfer, RELEASE } from './golfer';

function rig() {
  const scene = new Group();
  const pose = createGolfer(scene, (parent, x = 0, y = 0, z = 0) => {
    const child = new Group();
    child.position.set(x, y, z);
    parent.add(child);
    return child;
  });
  return { scene, pose };
}

test.each(['RHBH', 'RHFH', 'PUTT'])('%s plants the lead foot and reaches the release point', (style) => {
  const { scene, pose } = rig();
  const origin = new Vector3(4, 1, -31),
    grip = new Vector3();
  const lead = scene.getObjectByName(style === 'RHFH' ? 'ankle-1' : 'ankle1');
  const stance = { style, lean: 0, pitch: 5, power: 100 };
  const point = () => lead.getWorldPosition(new Vector3());
  pose(origin, 0.64, stance, 1, 0, 0, grip, 1);
  const start = point();
  for (const time of [0, 0.12, 0.27, RELEASE, 0.45, 0.7]) {
    pose(origin, 0.64, stance, 2, 1, time, grip, 1 / 60);
    expect(point().distanceTo(start)).toBeLessThan(0.015);
    if (time === RELEASE)
      expect(grip.distanceTo(origin.clone().add(new Vector3(0, 1.36, 0)))).toBeLessThan(0.01);
  }
});

test('backhand coils sideways, leads with the elbow and extends from the pocket', () => {
  const { scene, pose } = rig();
  const grip = new Vector3();
  const joint = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3());
  const frame = (time) =>
    pose(new Vector3(), 0, { style: 'RHBH', lean: 0, pitch: 5, power: 100 }, 2, 1, time, grip, 1 / 60);
  // Target is along negative Z.
  frame(0);
  expect(joint('shoulder1').z).toBeLessThan(joint('shoulder-1').z - 0.2);
  expect(grip.x).toBeLessThan(joint('pelvis').x - 0.3);
  expect(grip.z).toBeGreaterThan(joint('pelvis').z + 0.35);
  frame(RELEASE * 0.64);
  expect(joint('elbow1').z).toBeLessThan(grip.z - 0.18);
  expect(grip.distanceTo(joint('shoulder1'))).toBeLessThan(0.56);
  frame(RELEASE);
  expect(grip.distanceTo(joint('shoulder1'))).toBeGreaterThan(0.65);
});

test.each([0.1, 0.3, 0.65, 1])('putt at %s charge dips, transfers weight and finishes high', (charge) => {
  const { scene, pose } = rig();
  const grip = new Vector3();
  const joint = (name) => scene.getObjectByName(name).getWorldPosition(new Vector3());
  const frame = (time) =>
    pose(
      new Vector3(),
      0,
      { style: 'PUTT', lean: 0, pitch: 4, power: charge * 100 },
      1,
      charge,
      time,
      grip,
      1 / 60,
    );
  frame(0.13);
  const hips = joint('pelvis'),
    rear = joint('ankle-1');
  expect(rear.z - joint('ankle1').z).toBeGreaterThan(0.4);
  expect(grip.y).toBeLessThan(0.9);
  frame(0.28);
  expect(joint('pelvis').z).toBeLessThan(hips.z - 0.1);
  expect(grip.z).toBeGreaterThan(0.4);
  frame(RELEASE);
  expect(grip.distanceTo(new Vector3(0, 1.36, 0))).toBeLessThan(0.01);
  frame(RELEASE + 0.15);
  expect(grip.y).toBeGreaterThan(1.5);
  expect(joint('ankle-1').y).toBeGreaterThan(rear.y + 0.14);
});
