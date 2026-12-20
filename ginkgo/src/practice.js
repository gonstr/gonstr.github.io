import * as T from 'three';
import { ground, simulate, DT } from './course';
import { createGolfer, RELEASE } from './golfer';

const { smoothstep, lerp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0);
const attempt = 10;
const release = 1.65;
const pickup = 9.28;

function poseBuffer(actor) {
  const joints = [];
  actor.root.traverse((node) => {
    if (node.isBone) joints.push({ node, q: new T.Quaternion(), p: new T.Vector3() });
  });
  return joints;
}

// Cross the slope diagonally so the putts read side-on from both the
// approach and the usual landing zone to the left of the pin.
// Each miss lands at the next stance, just inside reach after he turns.
export function practice(scene, group, hole) {
  if (hole.n !== '2') return null;
  const actor = createGolfer(scene, group, 'practice');
  actor.root.name = 'Practice golfer';
  const disc = new T.Mesh(
    new T.CylinderGeometry(0.111, 0.111, 0.021, 32),
    new T.MeshToonMaterial({ color: 0xeaff56 }),
  );
  disc.name = 'Practice putter';
  disc.castShadow = true;
  scene.add(disc);
  const wrist = actor.root.getObjectByName('wrist1');
  const hand = new T.Vector3();

  const angle = -1.08;
  const across = new T.Vector3(1, 0, 0).applyAxisAngle(up, angle);
  const behind = new T.Vector3(0, 0, -1).applyAxisAngle(up, angle);
  const stations = [-1, 1].map((side) => {
    const feet = new T.Vector3(hole.x, 0, -hole.z)
      .addScaledVector(across, side * 4.15)
      .addScaledVector(behind, 0.93);
    feet.y = ground(hole, feet.x, -feet.z);
    const yaw = angle + (side * Math.PI) / 2;
    const origin = new T.Vector3(-0.235, 0, -1.095).applyAxisAngle(up, yaw).add(feet);
    const lie = feet
      .clone()
      .addScaledVector(across, -side * 0.51)
      .addScaledVector(behind, -side * 0.18);
    lie.y = ground(hole, lie.x, -lie.z) + 0.018;
    return { feet, yaw, origin, lie };
  });
  // Crossfade the shared walk and putt rigs at the same foot position.
  const joints = poseBuffer(actor);
  const settings = { style: 'PUTT', pitch: 0 };
  return function update(seconds, hidden = false) {
    actor.root.visible = disc.visible = !hidden;
    if (hidden) return;
    const index = Math.floor(seconds / attempt) % 2;
    const t = seconds % attempt;
    const from = stations[index],
      to = stations[1 - index];
    const discPos = disc.position;
    const walkMix = smoothstep(t, release + 0.33, release + 0.88);
    if (walkMix < 1) {
      actor(
        from.origin,
        from.yaw,
        settings,
        t,
        smoothstep(t, 0.55, 1.18),
        Math.max(0, t - release + RELEASE),
        hand,
        0,
      );
      if (walkMix > 0)
        for (const { node, q, p } of joints) {
          q.copy(node.quaternion);
          p.copy(node.position);
        }
    }
    // Accelerate into a steady walk and ease to a stop before bending down.
    const u = T.MathUtils.clamp((t - 2.6) / 5.65, 0, 1);
    const ramp = 0.09;
    const progress =
      (u < ramp ? (u * u) / (2 * ramp) : u > 1 - ramp ? 1 - ramp - (1 - u) ** 2 / (2 * ramp) : u - ramp / 2) /
      (1 - ramp);
    const bend = smoothstep(t, 8.68, pickup) * (1 - smoothstep(t, pickup, 9.95));
    if (walkMix > 0) {
      const feet = from.feet
        .clone()
        .lerp(to.feet, progress)
        .addScaledVector(behind, 0.54 * Math.sin(progress * Math.PI));
      feet.y = ground(hole, feet.x, -feet.z);
      const yaw = lerp(from.yaw, to.yaw, smoothstep(t, 8.04, 8.72));
      const gait = Math.min(1, u / ramp, (1 - u) / ramp);
      actor.walk(feet, yaw, progress * 16 * Math.PI, gait, 0, 0, t, { amount: bend, target: to.lie });
      if (walkMix < 1)
        for (const { node, q, p } of joints) {
          node.quaternion.slerp(q, 1 - walkMix);
          node.position.lerp(p, 1 - walkMix);
        }
      if (t >= pickup) {
        // Rise into the next ready position before the clock wraps.
        const ready = smoothstep(t, pickup + 0.17, attempt);
        for (const { node, q, p } of joints) {
          q.copy(node.quaternion);
          p.copy(node.position);
        }
        actor(to.origin, to.yaw, settings, t - attempt, 0, 0, hand, 0);
        for (const { node, q, p } of joints) {
          node.quaternion.slerp(q, 1 - ready);
          node.position.lerp(p, 1 - ready);
        }
        wrist.localToWorld(hand.set(0, -0.094, 0));
      }
    }
    disc.rotation.set(0, 0, 0);
    if (t < release) {
      discPos.copy(hand);
    } else if (t >= pickup) {
      discPos.copy(to.lie).lerp(hand, smoothstep(t, pickup, pickup + 0.15));
    } else {
      const f = T.MathUtils.clamp((t - release) / 1.08, 0, 1);
      const skip = T.MathUtils.clamp((t - release - 1.08) / 0.34, 0, 1);
      const direction = Math.sign(to.feet.x - from.feet.x);
      discPos.lerpVectors(from.origin, to.lie, f);
      discPos.addScaledVector(across, -direction * 0.68 * f * (1 - skip) ** 2);
      const land = ground(hole, discPos.x, -discPos.z) + 0.018;
      discPos.y =
        f < 1
          ? Math.max(land, lerp(from.origin.y + 1.36, to.lie.y, f) + 2.95 * f * (1 - f))
          : land + 0.14 * Math.sin(Math.PI * skip);
      disc.rotation.z = direction * (0.16 * Math.sin(Math.PI * f) + 0.31 * Math.sin(Math.PI * skip));
    }
  };
}

// At the far lip of 8B, throw out towards the downhill ninth.
// Preview points keep the practice disc independent of the live physics world.
export function hillPractice(scene, h, actor) {
  const { x, y, z, yaw } = h.nextTee;
  const feet = new T.Vector3(x, y + 0.06, -z);
  const waiting = feet.clone().add(new T.Vector3(-0.33, 0, 0.91).applyAxisAngle(up, yaw));
  const settings = { disc: 4, style: 'RHBH', lean: 0, aim: -T.MathUtils.radToDeg(yaw), pitch: 0, power: 75 };
  const { points } = simulate(h, settings, h.nextTee);
  const padHeight = feet.y - ground(h, x, z);
  const joints = poseBuffer(actor);
  const wrist = actor.root.getObjectByName('wrist1');
  const disc = new T.Mesh(
    new T.CylinderGeometry(0.11, 0.11, 0.02, 24),
    new T.MeshToonMaterial({ color: 0xffca53 }),
  );
  scene.add(disc);
  const hand = new T.Vector3();
  return {
    hide() {
      disc.visible = false;
    },
    update(now, delta) {
      const t = now % 9;
      const time = Math.max(0, t - 2);
      // Both ends of the loop are the same breathing, downrange idle.
      const throwing = smoothstep(t, 0.18, 1.07) * (1 - smoothstep(t, 3.08, 4.35));
      if (throwing < 1) actor.walk(waiting, yaw, 0, 0, 0, 0, now);
      if (throwing > 0) {
        if (throwing < 1)
          for (const { node, q, p } of joints) {
            q.copy(node.quaternion);
            p.copy(node.position);
          }
        actor(feet, yaw, settings, now, 0.75 * smoothstep(t, 1.05, 2), time, hand, delta);
        if (throwing < 1)
          for (const { node, q, p } of joints) {
            node.quaternion.slerp(q, 1 - throwing);
            node.position.lerp(p, 1 - throwing);
          }
      }
      const frame = (time - RELEASE) / (2 * DT);
      const index = Math.floor(frame);
      const sample = points[index];
      disc.visible = (t > 0.18 && time < RELEASE) || !!sample;
      if (sample) {
        const next = points[index + 1] || sample;
        disc.position.set(
          lerp(sample.x, next.x, frame - index),
          lerp(sample.y, next.y, frame - index) + padHeight,
          -lerp(sample.z, next.z, frame - index),
        );
      } else if (disc.visible) wrist.localToWorld(disc.position.set(0, -0.094, 0));
    },
  };
}
