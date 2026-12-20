import * as T from 'three';
import { center, clamp, ground, width } from './course';
import { meadow, surface } from './taby';

const tau = 2 * Math.PI;
const up = new T.Vector3(0, 1, 0);
const color = (hex) => new T.Color(hex);

export function floorColor(h, x, z, noise) {
  const kind = surface(h, x, z);
  const grain = noise(x * 0.6, z * 0.6),
    patch = noise(x * 0.16, z * 0.18);
  const d = Math.abs(x - center(h, z));
  const worn = clamp(
    (Math.min(width(h, z) * 0.58, 2.3) - d + 0.95 * patch + 0.65 * Math.sin(z * 0.4 + x * 0.5)) / 1.8,
    0,
    1,
  );
  if (kind === 'creek') return color(0x456965);
  if (kind === 'path')
    return color(h.district.road(x, z)?.paved ? 0x878685 : 0xc6ae8d).multiplyScalar(0.72 + grain * 0.35);
  if (kind === 'rock')
    return color(0x756e68)
      .lerp(color(0xd9d7d3), 0.35 + grain * 0.55)
      .multiplyScalar(0.77 + patch * 0.41);
  if (kind === 'grass') return color(0x76963a).lerp(color(0xb7c95e), 0.45 * worn + 0.35 * patch);
  return color(0x485f32)
    .lerp(color(0x88934c), patch)
    .lerp(color(0xa78771), clamp(0.24 + worn * 0.72 + 0.32 * (grain - 0.5), 0, 1))
    .multiplyScalar(0.66 + 0.46 * grain + 0.22 * patch);
}

// A single irregular whorl of needles. Layer the whorls low on spruce
// and cluster smaller, much flatter fans high up on Scots pines.
function needles() {
  const vertices = [];
  for (let i = 0; i < 19; i++) {
    const a = (i * tau) / 19,
      r = 0.72 + 0.28 * Math.sin(12.3 * i) ** 2;
    const at = (offset, radius, y) => [Math.cos(a + offset) * radius, y, Math.sin(a + offset) * radius];
    const tip = at(0, r, -0.22 - 0.18 * Math.cos(6.8 * i)),
      left = at(-0.25, 0.53, 0.15),
      right = at(0.25, 0.53, 0.15);
    vertices.push(
      0,
      1,
      0,
      ...right,
      ...left,
      ...left,
      ...right,
      ...tip,
      ...left,
      ...tip,
      ...at(-0.16, r * 0.94, -0.16),
      ...tip,
      ...right,
      ...at(0.16, r * 0.88, -0.14),
    );
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  g.computeVertexNormals();
  return g;
}

export function woodland(h, instances, paint, rand, noise) {
  // Crease the exposed bedrock and scatter needles, gravel and small roots
  // along the worn centre of the trail. These details sit below the rim.
  const litter = [];
  for (let i = 0; i < 3400; i++) {
    const z = rand() * (h.z + 6),
      x = center(h, z) + (rand() - 0.5) * 12;
    const kind = surface(h, x, z);
    if ((kind !== 'soil' && kind !== 'rock') || (z < 1.28 && Math.abs(x) < 1.25)) continue;
    litter.push({ x, z, y: ground(h, x, z), stone: kind === 'rock' });
  }
  instances(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshLambertMaterial(),
    litter,
    ({ x, y, z, stone }, m) => {
      const r = 0.02 + 0.13 * rand() ** 3;
      m.position.set(x, y + 0.008, -z);
      m.rotation.y = x * 0.24 + rand() * 2;
      m.scale.set(stone ? r * 1.7 : r, 0.012 + r * 0.14, stone ? 0.014 : r * 0.44);
      return color(stone ? 0x716d66 : rand() < 0.5 ? 0x60432f : 0xbfa580).multiplyScalar(
        0.69 + rand() * 0.57,
      );
    },
    false,
  );

  if (!h.worldForest) forestMeshes(h, instances, paint, rand, noise);
  const tree = h.n === '15' && h.trees.find(t => t.gate && Math.abs(t.z - 68) < 0.01);
  if (tree) {
    instances(
      new T.CylinderGeometry(tree.radius, tree.radius, 0.55, 12),
      new T.MeshLambertMaterial({ color: 0xf06b2d }),
      [tree],
      (t, m) => {
        m.position.set(t.x, t.base + 2.4, -t.z);
      },
    );
  }
  if (h.island) {
    instances(
      new T.CylinderGeometry(0.035, 0.035, 0.56, 6),
      new T.MeshLambertMaterial({ color: 0xfffceb }),
      Array.from({ length: 32 }, (_, i) => (i * tau) / 32),
      (a, m) => {
        const x = h.x + 10 * Math.cos(a),
          z = h.z + 10 * Math.sin(a);
        m.position.set(x, ground(h, x, z) + 0.24, -z);
      },
    );
  }
}

export function forestFloor(h, rand, grass, blooms) {
  for (let i = 0; i < 28500; i++) {
    const z = rand() * (h.z + 50) - 12;
    const diff = (rand() - 0.5) * (i < 10000 ? 20 : 76);
    const x = center(h, z) + diff;
    if (z < 1.4 && z > -3.5 && Math.abs(x) < 1.5) continue;
    if (h.nextTee && Math.hypot(x - h.nextTee.x, z - h.nextTee.z) < 3.6) continue;
    const type = surface(h, x, z);
    if (type !== 'grass' && type !== 'soil') continue;
    if (h.district.lots.some((l) => l.edge(x, z) < 0.5)) continue;
    const field = meadow(h, z);
    if (
      !field &&
      Math.abs(diff) < Math.min(width(h, z) * 0.67, 2.5) + Math.sin(z * 0.54 + x * 0.3) * 0.48 &&
      rand() < 0.98
    )
      continue;
    const green = h.n === '3' && Math.hypot(x - h.x, z - h.z) < 13;
    const item = { x, y: ground(h, x, z), z, short: green || (field && Math.abs(diff) < width(h, z) * 0.52) };
    grass.push(item);
    if (field && rand() < 0.034) blooms.push(item);
  }
}

export function forestMeshes(h, instances, paint, rand, noise) {
  const bark = paint(256, 512, (ctx, w, height) => {
    ctx.fillStyle = '#bdb4a3';
    ctx.fillRect(0, 0, w, height);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rand() < 0.5 ? '#36271c60' : '#fff6dc60';
      ctx.fillRect(w * rand(), height * rand(), rand() * 4 + 1, rand() * 36 + 3);
    }
  });
  const white = paint(256, 512, (ctx, w, height) => {
    ctx.fillStyle = '#eee9d9';
    ctx.fillRect(0, 0, w, height);
    for (let i = 0; i < 340; i++) {
      ctx.fillStyle = rand() < 0.5 ? '#443a32bd' : '#74685894';
      ctx.fillRect(w * rand(), height * rand(), rand() * 51, 1 + rand() * 5);
    }
  });
  const wood = new T.MeshLambertMaterial({ map: bark });
  const trunk = new T.CylinderGeometry(0.25, 1, 1, 10, 5);
  const fans = [],
    leaves = [],
    boughs = [];
  for (const birch of [false, true]) {
    instances(
      birch ? trunk.clone() : trunk,
      birch ? new T.MeshLambertMaterial({ map: white }) : wood,
      h.trees.filter((t) => (t.species === 'birch') === birch),
      (t, m) => {
        const height = t.height * 0.83;
        m.position.set(t.x, t.base + height / 2 - 0.23, -t.z);
        m.scale.set(t.radius, height, t.radius);
        if (birch) {
          for (let i = 0; i < 6; i++) {
            const a = i * 2.4 + t.x;
            leaves.push([
              t.x + Math.cos(a) * 1.25,
              t.base + t.height * (0.55 + 0.068 * i),
              -t.z + Math.sin(a) * 1.25,
              t.crown * (0.87 - i * 0.062),
              t.objectId,
            ]);
          }
          return color(0xeae4d4);
        }
        const pine = t.species === 'pine',
          layers = pine ? 6 : 10;
        for (let i = t.firstTier; i < layers; i++) {
          const f = i / layers,
            a = i * 2.4 + t.z;
          const radius = t.crown * (pine ? 0.83 - 0.34 * f : 1.13 - f);
          const shift = pine ? radius * 0.63 : radius * 0.075;
          if (pine || i % 2 === 0) {
            for (let k = 0; k < 4; k++) {
              const theta = a + 1.57 * k;
              const depth = t.base + t.height * ((pine ? 0.54 : 0.2) + f * (pine ? 0.36 : 0.7));
              boughs.push([
                t.x + Math.sin(theta) * radius * 0.7,
                depth,
                -t.z + Math.cos(theta) * radius * 0.7,
                radius,
                theta,
                pine,
                t.objectId,
              ]);
            }
          }
          fans.push([
            t.x + Math.sin(a) * shift,
            t.base + t.height * ((pine ? 0.56 : 0.22) + f * (pine ? 0.36 : 0.7)),
            -t.z + Math.cos(a) * shift,
            radius,
            a,
            pine,
            f,
            t.objectId,
          ]);
        }
        return color(t.species === 'pine' ? 0xa47351 : 0x795d46);
      },
    );
  }
  instances(new T.CylinderGeometry(0.44, 1, 1, 6), wood, h.branches, (b, m) => {
    const axis = new T.Vector3(b.dx, b.dy, -b.dz);
    m.position.set(b.x + b.dx / 2, b.y + b.dy / 2, -b.z - b.dz / 2);
    m.scale.set(b.radius, axis.length(), b.radius);
    m.quaternion.setFromUnitVectors(up, axis.normalize());
    return color(0x755946);
  });
  instances(
    needles(),
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    fans,
    ([x, y, z, r, a, pine, f], m) => {
      m.position.set(x, y, z);
      m.rotation.set(0.09 * Math.sin(a), a, 0.12 * Math.cos(a));
      m.scale.set(r, pine ? r * 0.72 : 1.85, r * 0.9);
      return color(pine ? 0x385b3b : 0x214637)
        .lerp(color(pine ? 0x85a54d : 0x508045), f * 0.86)
        .multiplyScalar(0.78 + rand() * 0.38);
    },
  );
  // Separate tufts break up the outline of each conifer tier.
  const spray = new T.IcosahedronGeometry(1, 0);
  instances(spray, new T.MeshLambertMaterial(), boughs, ([x, y, z, r, a, pine], m) => {
    m.position.set(x, y, z);
    m.rotation.set(0.08, a, 0.13);
    m.scale.set(0.54 * r, r * (pine ? 0.41 : 0.28), r * 0.53);
    return color(pine ? 0x456632 : 0x275037).multiplyScalar(0.68 + rand() * 0.78);
  });
  const cluster = new T.IcosahedronGeometry(1, 1);
  const pos = cluster.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(pos, i);
    v.multiplyScalar(0.84 + 0.3 * noise(v.x * 5 + v.y * 4, v.z * 5));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  cluster.computeVertexNormals();
  const leafTexture = paint(256, 256, (ctx) => {
    ctx.fillStyle = '#c6d6a3';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2700; i++) {
      ctx.fillStyle = i % 3 ? '#fafabe55' : '#20381b66';
      ctx.beginPath();
      ctx.ellipse(rand() * 256, rand() * 256, rand() * 6 + 1, rand() * 3, rand() * tau, 0, tau);
      ctx.fill();
    }
  });
  const foliage = new T.MeshLambertMaterial({ map: leafTexture });
  instances(cluster, foliage, leaves, ([x, y, z, r], m) => {
    m.position.set(x, y, z);
    m.scale.set(r, r * 1.4, r);
    m.rotation.y = y;
    return color(0x63933c).lerp(color(0xacc647), rand() * 0.74);
  });
  instances(
    cluster,
    foliage,
    h.brush.flatMap((t) => [t, t, t, t]),
    ({ x, y, z, r }, m, i) => {
      m.position.set(
        x + r * 0.5 * Math.sin(2.4 * i),
        y + r * (0.3 + 0.15 * (i % 3)),
        -z + r * 0.5 * Math.cos(2.4 * i),
      );
      m.scale.setScalar(0.63 * r);
      return color(0x40672a).lerp(color(0x96af45), rand() * 0.7);
    },
  );
  const granite = new T.IcosahedronGeometry(1, 1);
  const rock = granite.attributes.position,
    colors = [];
  for (let i = 0; i < rock.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(rock, i);
    const n = noise(v.x * 3 + v.y, v.z * 4);
    v.multiplyScalar(0.9 + n * 0.19);
    rock.setXYZ(i, v.x, v.y, v.z);
    const tint = color(0x817d78).lerp(color(0xbbb4a5), n * 0.8);
    if (v.y > 0.45 && n > 0.42) tint.lerp(color(0x78843d), 0.64);
    colors.push(...tint.toArray());
  }
  granite.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  granite.computeVertexNormals();
  instances(granite, new T.MeshStandardMaterial({ vertexColors: true }), h.stones, ({ x, y, z, r }, m) => {
    m.position.set(x, y, -z);
    m.scale.setScalar(r);
    m.rotation.y = x;
  });
 }
