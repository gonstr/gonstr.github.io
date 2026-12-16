import * as T from 'three';
import { bag, ground } from './course';

const v = (...args) => new T.Vector3(...args);
const { smoothstep: ease, lerp } = T.MathUtils;
const pi = Math.PI;
const durations = {
  five: 1.65,
  birdie: 1.85,
  ace: 3,
  tree: 1.9,
  laugh: 2,
  comfort: 2.4,
  oops: 1.8,
  flower: 4.7,
  bump: 1.8,
  rest: 4.3,
  exchange: 3.6,
  kiss: 3.3,
};
function mesh(parent, geometry, color, x, y, z) {
  const obj = new T.Mesh(geometry, new T.MeshStandardMaterial({ color, roughness: 0.88 }));
  obj.position.set(x, y, z);
  obj.castShadow = true;
  parent.add(obj);
  return obj;
}
function oval(parent, color, x, y, z, w, h, d) {
  const obj = mesh(parent, new T.SphereGeometry(1, 12, 9), color, x, y, z);
  obj.scale.set(w, h, d);
  return obj;
}
function group(parent, x = 0, y = 0, z = 0) {
  const obj = new T.Group();
  parent.add(obj);
  obj.position.set(x, y, z);
  return obj;
}
function daisy(parent) {
  const flower = group(parent);
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * pi) / 9;
    oval(flower, 0xfff4de, 0.037 * Math.cos(a), 0.037 * Math.sin(a), 0, 0.03, 0.015, 0.008).rotation.z = a;
  }
  oval(flower, 0xffb21d, 0, 0, 0.008, 0.025, 0.025, 0.015);
  return flower;
}
export function hairFlower(player) {
  const flower = daisy(player.root.getObjectByName('head'));
  flower.position.set(0.142, 0.055, -0.046);
  flower.rotation.y = 1.95;
  return flower;
}

function logPosition(h) {
  const x = h.x + (h.n === '14' ? 30 : 4);
  const z = h.z + (h.n === '14' ? -10 : 7);
  return v(x, ground(h, x, z), -z);
}

export function trailLog(scene, h) {
  if (h.n !== '14' && h.n !== '15') return;
  const parent = group(scene);
  parent.name = 'trailLog';
  parent.position.copy(logPosition(h));
  if (h.n === '14') {
    const { x, z } = parent.position;
    const { dx, dz } = h.district.road(x, -z, 5);
    parent.rotation.y = Math.atan2(dz, dx);
  }
  const bark = 0x633d28;
  mesh(parent, new T.CylinderGeometry(0.285, 0.305, 3.2, 16), bark, 0, 0.26, 0.06).rotation.z = pi / 2;
  for (const sign of [-1, 1]) {
    for (const [r, c] of [
      [0.25, 0xdfaf70],
      [0.18, 0xc78556],
      [0.16, 0xd89f6a],
      [0.08, 0xbe8054],
    ]) {
      mesh(
        parent,
        new T.CylinderGeometry(r, r, 0.01, 20),
        c,
        sign * (1.61 - r * 0.03),
        0.26,
        0.06,
      ).rotation.z = pi / 2;
    }
  }
  for (let i = 0; i < 17; i++) {
    const a = (i * 2 * pi) / 17;
    oval(
      parent,
      i % 2 ? 0x583624 : 0x714835,
      0,
      0.26 + 0.28 * Math.cos(a),
      0.06 + 0.28 * Math.sin(a),
      1.59,
      0.035,
      0.035,
    );
  }
  for (let i = 0; i < 9; i++)
    oval(parent, 0x74813d, 1.1 + 0.29 * Math.sin(i), 0.53, 0.06 + 0.12 * Math.cos(i), 0.14, 0.045, 0.09);
}
// Place the pair just off the pin or lie, with a clear sightline back to them.
export function stage(h, origin) {
  let best = Infinity,
    base;
  for (const side of [-1, 1])
    for (const depth of [0.65, -1.1, 1.8]) {
      const x = origin.x + side * 1.48,
        z = -origin.z + depth;
      const slope = Math.abs(ground(h, x - 0.55, -z) - ground(h, x + 0.55, -z));
      const inView = (t) => Math.abs(t.x - x) < 1.1 + (t.r || t.radius) && -t.z > z - 0.6 && -t.z < z + 4;
      const score = slope + h.trees.filter(inView).length + h.stones.filter(inView).length;
      if (score < best) {
        best = score;
        base = v(x, ground(h, x, -z), z);
      }
    }
  return base;
}

export function placeHeart(heart, her, tom, camera, lift) {
  const left = her.root.getObjectByName('head').getWorldPosition(v());
  const right = tom.root.getObjectByName('head').getWorldPosition(v());
  heart.position.lerpVectors(left, right, 0.5);
  heart.position.y = Math.max(left.y, right.y) + lift;
  heart.lookAt(camera.position);
}

export function moments(scene, h, her, tom, heart, flower) {
  const props = group(scene);
  const assets = new Map();
  const head = (who) => who.root.getObjectByName('head');
  function hide() {
    for (const { root } of assets.values()) root.visible = false;
  }
  function prepare(event) {
    hide();
    const { kind, origin, disc } = event;
    const base = kind === 'rest' ? logPosition(h) : stage(h, origin);
    props.position.copy(base);
    if (!assets.has(kind)) {
      const root = group(props);
      const asset = { root };
      if (kind === 'exchange') {
        asset.disc = mesh(root, new T.CylinderGeometry(0.107, 0.109, 0.02, 36), 0xffffff, 0, 0, 0);
        mesh(asset.disc, new T.CylinderGeometry(0.046, 0.046, 0.001, 32), 0xffedcc, 0, 0.011, 0);
      }
      if (kind === 'flower') {
        asset.bloom = daisy(root);
        mesh(asset.bloom, new T.CylinderGeometry(0.005, 0.005, 0.2), 0x648537, 0, -0.1, 0);
        oval(asset.bloom, 0x88a741, 0.026, -0.126, 0, 0.048, 0.015, 0.01).rotation.z = 0.42;
      }
      assets.set(kind, asset);
    }
    const asset = assets.get(kind);
    asset.root.visible = true;
    if (asset.disc) asset.disc.material.color.set(bag[disc].color);
    const at = (x, y, z = 0) => base.clone().add(v(x, y, z));
    const floor = (x, z) => at(x, ground(h, base.x + x, -base.z - z) - base.y, z);
    const duration = event.line ? 2.6 : durations[kind];
    return (elapsed, camera, target) => {
      const t = Math.min(elapsed, duration);
      const step = (a, b) => ease(t, a, b);
      const pulse = (a, b, c, d) => step(a, b) - step(c, d);
      const actor = event.bot ? tom : her,
        friend = event.bot ? her : tom;
      const seated = kind === 'rest',
        close = kind === 'comfort' || seated;
      const gift = kind === 'flower' || kind === 'exchange';
      const lean = kind === 'kiss' ? pulse(0.48, 1.45, 1.83, 2.56) : 0;
      const hug = kind === 'ace' ? step(0.12, 1.22) : 0;
      const together = close ? step(0.12, 1.28) : 0;
      let gap = 0.47,
        height = 1.21,
        zoom = 2.36;
      if (seated) {
        gap = 0.237;
        height = 0.93;
        zoom = 3.6;
      } else if (close) {
        gap = lerp(0.52, 0.27, together);
      } else if (kind === 'ace') {
        gap = lerp(1.55, 0.19, hug);
        zoom = 4.6 - 2.35 * hug;
      } else if (kind === 'kiss') {
        gap = 0.244;
        height = 1.33;
      } else if (gift) {
        gap = 0.52;
        height = 0.97 + 0.23 * step(2.26, 3.24);
        zoom = 3.1 - 0.75 * step(2.26, 3.24);
      }
      const front = close || kind === 'kiss' || kind === 'oops';
      const yaw = front ? pi - 0.1 : 1.92;
      const pick = gift ? pulse(0.08, 0.81, 1, 1.8) : 0;
      const jump = kind === 'birdie' ? 0.16 * Math.sin(pi * step(0.12, 0.68)) : 0;
      const grip = floor(0.17, 0.39);
      grip.y += kind === 'flower' ? 0.11 : 0.022;
      grip.lerp(at(0, 1.07, 0.22), step(0.96, 1.83));
      const placement = step(2.26, 3.24);
      for (const [who, sign] of [
        [her, -1],
        [tom, 1],
      ]) {
        const pos = seated ? at(sign * gap, 0, 0.15) : floor(sign * gap, 0);
        if (who === actor) pos.y += jump;
        const stride = kind === 'ace' ? hug * 8 : together * 1.6;
        const gait =
          kind === 'ace' ? Math.sin(pi * hug) : close && !seated ? 0.46 * Math.sin(pi * together) : 0;
        who.walk(
          pos,
          sign * yaw,
          stride,
          gait,
          seated ? 1 : 0,
          0,
          t,
          who === tom && gift ? { amount: pick, target: grip, arm: -1 } : null,
        );
      }
      camera.position.copy(at(0.32 - (0.57 * t) / duration, height + 0.32, zoom));
      target.copy(at(0, height));
      heart.visible = false;
      if (gift) {
        const hair = head(her).localToWorld(flower.position.clone());
        const destination = kind === 'flower' ? hair : at(-0.23, 0.86, 0.34);
        grip.lerp(destination, placement);
        tom.reach(-1, grip.clone().add(v(0.062, 0, 0)), pulse(0.05, 0.75, 2.14, 2.51));
        her.reach(
          1,
          grip.clone().add(v(-0.056, 0, 0)),
          step(1.61, 2.13) * (kind === 'flower' ? 1 - step(3.26, 3.99) : 1),
        );
        const obj = asset.bloom || asset.disc;
        obj.position.copy(grip).sub(base);
        if (asset.bloom) {
          obj.position.y += 0.12 * (1 - placement);
          obj.visible = t < 3.22;
          flower.visible = !obj.visible;
        } else obj.rotation.x = 0.15 * step(1, 1.84) + 0.37 * placement;
        head(her).rotation.x -= 0.36 * (1 - step(1.5, 2.24));
        head(tom).rotation.x -= 0.24 * pulse(0, 0.5, 1.3, 2.2);
      } else if (seated || kind === 'comfort') {
        const nest = step(0.36, 1.84);
        her.root.getObjectByName('spine').rotation.z += 0.24 * nest;
        head(her).rotation.z += 0.32 * nest;
        head(tom).rotation.z -= 0.16 * nest;
        tom.reach(1, at(-0.34, seated ? 1.09 : 1.34, -0.04), nest);
      } else if (kind === 'kiss') {
        const spine = her.root.getObjectByName('spine');
        spine.rotation.z += 0.51 * lean;
        head(her).rotation.y += 1.2 * lean;
        head(her).rotation.z += 0.14 * lean;
        head(tom).rotation.y -= 0.44 * step(1.56, 2.26);
        head(tom).rotation.z -= 0.23 * pulse(1.42, 1.85, 2.03, 2.93);
        heart.visible = true;
        placeHeart(heart, her, tom, camera, 0.39 + 0.13 * step(1.45, 3.26));
        heart.scale.setScalar(0.74 * pulse(1.44, 1.76, 2.75, 3.28));
      } else if (kind === 'ace') {
        for (const side of [-1, 1]) {
          her.reach(side, tom.root.position.clone().add(v(0.14, 1.2, side * 0.16)), hug);
          tom.reach(side, her.root.position.clone().add(v(-0.14, 1.34, -side * 0.16)), hug);
        }
      } else if (kind === 'tree' || kind === 'laugh') {
        for (const who of [friend, actor]) {
          if (who === actor && kind === 'tree')
            head(who).rotation.y += 0.47 * Math.sin(11 * t) * pulse(0, 0.2, 1.3, 1.86);
          else {
            const beat = Math.sin(15 * t) * pulse(0, 0.27, 1.3, 1.85);
            who.root.getObjectByName('spine').rotation.x += 0.1 * beat;
            head(who).rotation.x += 0.14 + 0.12 * beat;
          }
        }
      } else if (kind === 'oops') {
        head(tom).rotation.x -= 0.36 * step(0.16, 0.65);
        tom.reach(1, head(tom).localToWorld(v(0.03, 0, -0.19)), pulse(0, 0.52, 1.1, 1.77));
        head(her).rotation.y += 0.78;
      } else {
        const fist = kind === 'bump';

        for (const [who, side] of [
          [her, 1],
          [tom, -1],
        ]) {
          const offers = fist ? who === actor : who === tom;
          const tap = pulse(offers ? 0.06 : 0.29, offers ? 0.55 : 0.7, 0.78, 1.52);
          who.reach(side, at(-side * 0.025, (fist ? 1.15 : 1.68) - 0.12 * step(0.76, 1), 0.22), tap);
        }
      }
      return t >= duration;
    };
  }
  return { prepare, hide };
}
