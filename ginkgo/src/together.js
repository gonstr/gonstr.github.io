import { david, matchFor, invitationFor } from './matches';
import { hillPractice } from './practice';
import * as T from 'three';
import { ground, lineUp, stanceHeight, tee } from './course';
import { stage, moments, hairFlower, placeHeart } from './pairMoments';
import { createGolfer } from './golfer';

const { smoothstep, lerp } = T.MathUtils;
const point = (...args) => new T.Vector3(...args);
const up = point(0, 1, 0);

function makeHeart(scene) {
  const shape = new T.Shape();
  shape.moveTo(0, -0.13);
  shape.bezierCurveTo(-0.34, 0.07, -0.1, 0.24, 0, 0.095);
  shape.bezierCurveTo(0.1, 0.24, 0.34, 0.07, 0, -0.13);
  const heart = new T.Mesh(
    new T.ShapeGeometry(shape),
    new T.MeshBasicMaterial({ color: 0xff577a, side: T.DoubleSide }),
  );
  heart.visible = false;
  scene.add(heart);
  return heart;
}

export function together(scene, group, h, player) {
  const withDavid = (invitationFor(h.n) || matchFor(h.n)) === david;
  const companion = createGolfer(scene, group, withDavid ? 'practice' : 'partner');
  const drives = h.n === '8B' && hillPractice(scene, h, companion);
  const heart = makeHeart(scene);
  const flower = hairFlower(player);
  flower.visible = false;
  const events = moments(scene, h, player, companion, heart, flower);
  let drawMoment, davidWalker, walkPath;
  const floor = (x, z) => point(x, ground(h, x, -z), z);
  const hill = withDavid ? stage(h, h).add(point(1.05, 0, 0)) : floor(h.x + 3.2, -h.z - 1.7);
  let walkOffset = 0;
  let mode = null,
    start = 0;
  function begin(next) {
    if (mode === next) return;
    events.hide();
    if (next === 'walk') {
      davidWalker ||= createGolfer(scene, group, 'practice');
      walkPath ||= new T.CatmullRomCurve3(h.district.walkBack.map(([x, z]) => point(x, 0, -z)));
    }
    if (davidWalker) davidWalker.root.visible = next === 'walk';
    if (drives) drives.hide();
    drawMoment = next?.kind ? events.prepare(next) : null;
    walkOffset = 0;
    mode = next;
    start = performance.now();
    heart.visible = false;
  }

  // Anchor the spectator to the fairway, independent of camera and release angle.
  let lastLie, waitingSpot;
  function beside(lie) {
    if (lastLie?.x === lie.x && lastLie.z === lie.z) return waitingSpot;
    lastLie = { x: lie.x, z: lie.z };
    const heading = -T.MathUtils.degToRad(lineUp(h, lie));
    const side = Math.random() < 0.5 ? -1 : 1;
    let best = Infinity;
    for (let i = 0; i < 12; i++) {
      const lateral = side * (i % 2 ? -1 : 1) * (1.55 + Math.random() * 1.05);
      const offset = point(lateral, 0, 0.75 + Math.random() * 1.15).applyAxisAngle(up, heading);
      const x = lie.x + offset.x;
      const z = -lie.z + offset.z;
      const at = floor(x, z);
      const blocked = (t) => Math.hypot(t.x - x, t.z + z) < (t.radius ?? t.r) + 0.45;
      const obstructed = h.trees.some(blocked) || h.stones.some(blocked);
      const score = Math.abs(at.y - ground(h, lie.x, lie.z)) + (obstructed ? 10 : 0);
      if (score < best) {
        best = score;
        waitingSpot = at;
      }
      if (best < 0.55) break;
    }
    return waitingSpot;
  }

  function idle(now, computer, lie, delta) {
    const other = computer ? player : companion;
    other.root.visible = !!lie || !!drives;
    if (drives) return drives.update(now, delta);
    if (!other.root.visible) return;
    const at = beside(lie);
    const yaw = Math.atan2(at.x - h.x, at.z + h.z);
    other.walk(at, yaw, 0, 0, 0, 0, now);
  }

  function explainMiss(t, camera, target) {
    // Look back at David from his playing partner’s side of the tee.
    player.root.visible = false;
    const feet = point(tee.x, stanceHeight(h, tee), -tee.z);
    const gesture = smoothstep(t, 0.15, 0.65) - smoothstep(t, 1.5, 2.3);
    companion.walk(feet, Math.PI - 0.22, 0, 0, 0, 0, t);
    companion.reach(1, feet.clone().add(point(-0.58, 1.52, 0.34)), gesture);
    const head = companion.root.getObjectByName('head');
    head.rotation.z += gesture * 0.14;
    head.rotation.x += Math.sin(t * 8) * gesture * 0.07;
    target.copy(feet).add(point(0, 1.33, 0));
    camera.position.copy(feet).add(point(-0.52, 1.58, 2.05));
  }

  function greet(t, camera, target) {
    const close = mode === 'ask' ? 0 : smoothstep(t, 0.22, 1.65);
    const embrace = smoothstep(close, 0.48, 1);
    const left = floor(hill.x - lerp(2.1, 0.39, close), hill.z + 0.07 * close);
    const right = floor(hill.x, hill.z - 0.07 * close);
    player.walk(left, -Math.PI / 2, close * 3 * Math.PI, Math.sin(close * Math.PI), 0, 0, t);
    companion.walk(right, Math.PI / 2, 0, 0, 0, 0, t);
    for (const side of [-1, 1]) {
      player.reach(side, right.clone().add(point(0.14, 1.18, 0.19 * side)), embrace);
      companion.reach(side, left.clone().add(point(-0.14, 1.36, -0.19 * side)), embrace);
    }
    target.copy(left).lerp(right, 0.5);
    camera.position.copy(target).add(point(-0.45, 1.53, 4.7 - close * 0.85));
    target.y += 0.75 + 0.27 * close;
    if (mode === 'hug') {
      heart.visible = true;
      placeHeart(heart, player, companion, camera, 0.48 + 0.29 * smoothstep(t, 1.3, 2.9));
      heart.scale.setScalar(
        (smoothstep(t, 1.23, 1.55) + 0.27 * Math.sin(Math.PI * smoothstep(t, 1.55, 1.81))) *
          (1 - smoothstep(t, 2.55, 3.3)),
      );
    }
    return mode === 'hug' && t >= 3.6;
  }

  function leave(t, camera, target) {
    const start = walkPath.points[0];
    const heading = walkPath.points[1].clone().sub(start).normalize();
    const right = heading.clone().cross(up);
    // The camera eases to a stop. The walkers continue under the result overlay.
    const elapsed = Math.min(t, 9);
    const freeze = smoothstep(elapsed, 4.5, 9);
    const focus = start.clone().addScaledVector(heading, elapsed * 1.39);
    focus.y = ground(h, focus.x, -focus.z);
    camera.position
      .copy(focus)
      .addScaledVector(heading, -4.2 - 0.44 * elapsed)
      .addScaledVector(right, 1.55);
    camera.position.y += 1.64 + elapsed * 0.19;
    target.copy(focus).addScaledVector(heading, 0.8);
    target.y += 0.94;
    const fixed = start.clone().addScaledVector(heading, 4.9).addScaledVector(right, -4.15);
    fixed.y = ground(h, fixed.x, -fixed.z) + 2.85;
    camera.position.lerp(fixed, freeze);
    target.lerp(
      fixed
        .clone()
        .addScaledVector(heading, 12)
        .add(point(0, -0.74, 0)),
      freeze,
    );

    const distance = t * 1.39;
    const length = walkPath.getLength();
    if (distance >= length) {
      player.root.visible = companion.root.visible = davidWalker.root.visible = false;
      return true;
    }
    const progress = distance / length;
    const middle = walkPath.getPointAt(progress);
    const forward = walkPath.getTangentAt(progress);
    const side = forward.clone().cross(up);
    const yaw = Math.atan2(-forward.x, -forward.z);
    const hold = smoothstep(t, 3.1, 4.9);
    for (const [who, lane, lag, step, phase] of [
      [davidWalker, -1, 0.29, 0.56, 1.8],
      [player, 0, 0, 0.545, 0],
      [companion, 1, 0.14, 0.57, 3.5],
    ]) {
      const gap = lane === 1 ? lerp(0.97, 0.78, hold) : 0.97;
      const pos = middle
        .clone()
        .addScaledVector(side, lane * gap)
        .addScaledVector(forward, -lag);
      pos.y = ground(h, pos.x, -pos.z);
      const stride = (distance * Math.PI) / step + phase;
      who.walk(pos, yaw, stride, 1, 0, 0, t + phase);
    }
    const hands = player.root.position.clone().lerp(companion.root.position, 0.5);
    hands.addScaledVector(forward, 0.08 + 0.08 * Math.sin(distance * 5.6));
    hands.y += 0.76 + 0.025 * Math.sin(distance * 11);
    player.reach(1, hands, hold);
    companion.reach(-1, hands, hold);
    return t >= 9;
  }
  return {
    begin,
    idle,
    companion,
    hidePractice() {
      companion.root.visible = false;
      drives.hide();
    },
    flower,
    draw(now, camera, target, skip) {
      player.root.visible = companion.root.visible = true;
      const t = Math.max(0, (now - start) / 1000);
      if (mode === 'rethrow') return explainMiss(t, camera, target);
      if (drawMoment) return drawMoment(skip ? Infinity : t, camera, target);
      if (mode === 'walk') {
        if (skip && t + walkOffset < 9) walkOffset = 9 - t;
        return leave(t + walkOffset, camera, target);
      }
      return greet(t, camera, target);
    },
  };
}
