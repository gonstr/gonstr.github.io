import { together } from './together';
import { practice, hillPractice } from './practice';
import { Group, Vector3 } from 'three';
import { createGolfer, RELEASE } from './golfer';

function rig(outfit) {
  const scene = new Group();
  const pose = createGolfer(scene, (parent, x = 0, y = 0, z = 0) => {
    const child = new Group();
    child.position.set(x, y, z);
    parent.add(child);
    return child;
  }, outfit);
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
  const finish = grip.clone();
  frame(RELEASE + 1);
  expect(grip.distanceTo(finish)).toBeLessThan(0.01);
  frame(RELEASE + 1.4);
  const halfway = grip.y;
  expect(halfway).toBeLessThan(finish.y);
  frame(RELEASE + 1.8);
  expect(grip.y).toBeLessThan(halfway);
  expect(grip.y).toBeLessThan(1);
  expect(joint('ankle-1').distanceTo(rear)).toBeLessThan(0.02);
});

test('the practice golfer misses, collects the putter and repeats only on Täby 2', () => {
  const scene = new Group();
  const group = (parent, x = 0, y = 0, z = 0) => {
    const child = new Group();
    child.position.set(x, y, z);
    parent.add(child);
    return child;
  };
  const hole = { x: 17, z: 52, height: () => 0 };
  expect(practice(scene, group, hole)).toBeNull();
  expect(practice(scene, group, { ...hole, n: '1' })).toBeNull();
  expect(scene.children).toHaveLength(0);
  const frame = practice(scene, group, { ...hole, n: '2' });
  const golfer = scene.getObjectByName('Practice golfer');
  const disc = scene.getObjectByName('Practice putter');
  const pin = new Vector3(hole.x, 0, -hole.z);
  frame(0);
  const start = golfer.position.clone();
  const firstGrip = disc.position.clone();
  for (const t of [0, 10]) {
    frame(t);
    const feet = golfer.position.clone();
    let gap = Infinity;
    for (let i = 0; i <= 90; i++) {
      frame(t + 1.65 + i / 60);
      const p = disc.position.clone().setY(0);
      gap = Math.min(gap, p.distanceTo(pin));
    }
    expect(gap).toBeGreaterThan(0.58);
    expect(gap).toBeLessThan(1.2);
    expect(disc.position.distanceTo(feet)).toBeGreaterThan(7);
    expect(disc.position.y).toBeCloseTo(0.018);
    const lie = disc.position.clone();
    frame(t + 9.28);
    expect(disc.position.distanceTo(lie)).toBeLessThan(0.001);
    const grip = golfer.getObjectByName('wrist1').localToWorld(new Vector3(0, -0.094, 0));
    expect(grip.distanceTo(lie)).toBeLessThan(0.13);
    frame(t + 9.999);
    expect(disc.position.y).toBeGreaterThan(1);
  }
  frame(20);
  expect(golfer.position.distanceTo(start)).toBeLessThan(0.001);
  expect(disc.position.distanceTo(firstGrip)).toBeLessThan(0.001);
});

test.each([-1, 1])('straddle %s keeps both feet down and releases at the flight origin', (side) => {
  const { scene, pose } = rig();
  const origin = new Vector3(),
    hand = new Vector3();
  const frame = (time) => {
    pose(origin, 0, { style: 'PUTT', pitch: 4, straddle: { side } }, 1, 1, time, hand, 0.016);
    return [-1, 1].map((s) => scene.getObjectByName('ankle' + s).getWorldPosition(new Vector3()));
  };
  const feet = frame(0);
  expect(feet[0].distanceTo(feet[1])).toBeGreaterThan(0.8);
  const planted = frame(RELEASE);
  feet.forEach((foot, i) => expect(foot.distanceTo(planted[i])).toBeLessThan(0.025));
  expect(hand.distanceTo(new Vector3(0, 1.36, 0))).toBeLessThan(0.02);
});

test('Tom eases into his wait and the next throw without snapping back', () => {
  const { scene, pose } = rig();
  const h = { x: 12, z: 0, height: () => 0, nextTee: { x: 1, y: 0.12, z: 6, yaw: -1.16 } };
  const loop = hillPractice(scene, h, pose);
  const joints = ['head', 'wrist1', 'ankle-1', 'pelvis'].map((name) => scene.getObjectByName(name));
  const sample = (t) => {
    loop.update(t, 1 / 60);
    return joints.map((node) => node.getWorldPosition(new Vector3()));
  };
  for (const at of [0.18, 1.07, 3.08, 3.35, 4.35, 9, 9.18, 10.07]) {
    const a = sample(at - 0.001),
      b = sample(at + 0.001);
    a.forEach((p, i) => expect(p.distanceTo(b[i])).toBeLessThan(0.02));
  }
});

test('David joins Anna and Tom only for the closing walk', () => {
  const { scene, pose } = rig();
  const group = (parent) => {
    const g = new Group();
    parent.add(g);
    return g;
  };
  const h = {
    n: '18',
    x: 0,
    z: 35,
    height: () => 0,
    district: {
      walkBack: [
        [0, 0],
        [0, 40],
      ],
    },
  };
  const pair = together(scene, group, h, pose);
  const walkers = () => scene.children.filter((c) => c.visible && c.getObjectByName('pelvis'));
  expect(walkers()).toHaveLength(2);
  pair.begin('walk');
  const start = performance.now();
  const camera = { position: new Vector3() };
  const draw = (ms) => pair.draw(start + ms, camera, new Vector3(), false);
  draw(2100);
  const groupWalk = walkers();
  expect(groupWalk).toHaveLength(3);
  const positions = groupWalk.map((w) => w.position.x).sort((a, b) => a - b);
  positions.forEach((x, i) => expect(x).toBeCloseTo((i - 1) * 0.97, 6));
  expect(draw(9500)).toBe(true);
  const fixed = camera.position.clone();
  const before = pose.root.position.clone();
  const hand = (who, side) =>
    who.root.getObjectByName('wrist' + side).localToWorld(new Vector3(0, -0.094, 0));
  expect(hand(pose, 1).distanceTo(hand(pair.companion, -1))).toBeLessThan(0.08);
  draw(12500);
  expect(camera.position.distanceTo(fixed)).toBeLessThan(0.001);
  expect(pose.root.position.distanceTo(before)).toBeGreaterThan(3);
  pair.begin(null);
  expect(walkers()).toHaveLength(2);
});

test.each(['RHBH', 'RHFH', 'PUTT'])('David mirrors the %s grip around the release line', (style) => {
  const right = rig().pose;
  const left = rig('practice').pose;
  const grip = (pose, time) => {
    const hand = new Vector3();
    const motion = pose === left ? style.replace('RH', 'LH') : style;
    pose(new Vector3(), 0, { style: motion, lean: pose.throwSide * 12, pitch: 5, power: 100 }, 1, 1, time, hand, 1);
    return hand;
  };
  for (const time of [0, 0.25, RELEASE, 0.6]) {
    const expected = grip(right, time);
    expected.x *= -1;
    expect(grip(left, time).distanceTo(expected)).toBeLessThan(0.001);
  }
});

test.each(['RHBH', 'RHFH'])('Kevin slips on the lead foot and recovers on %s', (style) => {
  const { scene, pose } = rig('kevin');
  expect(scene.getObjectByName('Cap K').children).toHaveLength(3);
  const foot = scene.getObjectByName(style === 'RHFH' ? 'ankle-1' : 'ankle1');
  const pelvis = scene.getObjectByName('pelvis');
  const frame = (time, slip) => {
    const grip = new Vector3();
    pose(new Vector3(), 0, { style, slip, lean: 0, pitch: 5, power: 100 }, 0, 1, time, grip, 1);
    return { foot: foot.getWorldPosition(new Vector3()), hip: pelvis.position.y, grip };
  };
  expect(frame(0.2, true).foot.distanceTo(frame(0.2, false).foot)).toBeLessThan(0.001);
  expect(frame(RELEASE, true).grip.distanceTo(new Vector3(0, 1.36, 0))).toBeLessThan(0.01);
  const skid = frame(0.55, true);
  const steady = frame(0.55, false);
  expect(skid.foot.z).toBeLessThan(steady.foot.z - 0.08);
  expect(skid.hip).toBeLessThan(steady.hip - 0.07);
  expect(frame(1, true).foot.distanceTo(frame(1, false).foot)).toBeLessThan(0.001);
});
