import * as T from 'three';
import { isForehand } from './flightPath';
import motion from './throws.json';

const V = (...args) => new T.Vector3(...args);
const down = V(0, -1, 0);
const blend = T.MathUtils.lerp;
const ease = (t) => T.MathUtils.smoothstep(t, 0, 1);
const pi = Math.PI;
export const RELEASE = 0.4;

function joint(parent, name, x = 0, y = 0, z = 0) {
  const node = new T.Bone();
  node.name = name;
  node.position.set(x, y, z);
  parent.add(node);
  return node;
}

// Two segment IK. The pole chooses which way the elbow or knee folds.
// Joint rotations are solved in the parent frame to keep the target planted.
function solve(upper, lower, target, pole, a, b) {
  const axis = target.clone().sub(upper.position);
  const length = T.MathUtils.clamp(axis.length(), Math.abs(a - b) + 0.001, a + b - 0.0001);
  axis.normalize();
  const along = (length * length + a * a - b * b) / (2 * length);
  const bend = pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const mid = axis
    .clone()
    .multiplyScalar(along)
    .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - along * along)));
  upper.quaternion.setFromUnitVectors(down, mid.clone().normalize());
  const end = axis
    .multiplyScalar(length)
    .sub(mid)
    .normalize()
    .applyQuaternion(upper.quaternion.clone().invert());
  lower.quaternion.setFromUnitVectors(down, end);
}

// Blend measured flexion into the reach, plant and recovery phases. Both clips
// are sampled from behind. Frame 16 (backhand) and frame 10 (forehand) release.
function sample(fore, charge, time) {
  const track = fore ? motion.forehand : motion.backhand;
  const load = fore ? 5 : 10,
    release = fore ? 10 : 16;
  const frame =
    time === 0
      ? load * charge
      : time <= RELEASE
        ? blend(load * charge, release, ease(time / RELEASE))
        : blend(release, 20, ease((time - RELEASE) / 0.46));
  const i = Math.floor(frame);
  return track[i].map((x, k) => blend(x, track[Math.min(20, i + 1)][k], frame - i));
}

export function createGolfer(scene, group, outfit = 'player') {
  const root = group(scene);
  const hip = joint(root, 'pelvis');
  const spine = joint(hip, 'spine', 0, 0.165);
  const head = joint(spine, 'head', 0, 0.523, -0.028);
  const paul = outfit === 'paul';
  const kevin = outfit === 'kevin';
  const maxi = outfit === 'maxi';
  const partner = outfit === 'partner';
  // David uses the practice model in both solo and multiplayer rounds.
  const throwSide = outfit === 'practice' ? -1 : 1;
  const practice = outfit !== 'player';
  const cream = 0xffedc3,
    skin = paul ? 0xcb8552 : 0xeaa168,
    jacketColor = paul ? 0xfa419e : kevin ? 0x293344 : maxi ? 0x146ad3 : partner ? 0x65703d : practice ? 0x8898aa : 0xf8661a,
    trim = paul ? 0xc82277 : kevin || maxi ? 0x141a25 : partner ? 0x343927 : practice ? 0x243249 : 0xd34914,
    trousers = paul ? 0x101013 : 0x191922,
    pink = 0xff69a6,
    gold = 0xdba042,
    hair = 0x653721,
    chestnut = 0x442319,
    light = 0x804426,
    ink = 0x29202a;
  const materials = new Map();
  const sphere = new T.SphereGeometry(1, 18, 12);
  function material(color) {
    if (!materials.has(color)) materials.set(color, new T.MeshToonMaterial({ color }));
    return materials.get(color);
  }
  function part(parent, color, x, y, z, w, h, d, geo = sphere) {
    const m = new T.Mesh(geo, material(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  // Circular cross sections form continuous sleeves, trousers and jacket.
  // At each seam vertices share the parent and child bone's skin weights.
  function garment(parent, child, color, rows, depth = 1) {
    const geo = new T.LatheGeometry(
      rows.map(([y, r]) => new T.Vector2(r, y)),
      28,
    );
    geo.scale(1, 1, depth);
    const p = geo.attributes.position;
    const indices = [],
      weights = [];
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i);
      const t = T.MathUtils.smoothstep((y - child.position.y) * Math.sign(child.position.y), -0.095, 0.095);
      indices.push(0, 1, 0, 0);
      weights.push(1 - t, t, 0, 0);
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4));
    const mesh = new T.SkinnedMesh(geo, material(color));
    parent.add(mesh);
    parent.updateWorldMatrix(true, true);
    mesh.bind(new T.Skeleton([parent, child]));
    mesh.castShadow = mesh.receiveShadow = true;

    mesh.frustumCulled = false;
    return mesh;
  }
  const jacket = [
    [-0.092, 0],
    [-0.092, 0.218],
    [-0.064, 0.221],
    [0.018, 0.205],
    [0.092, 0.195],
    [0.145, 0.194],
    [0.26, 0.19],
    [0.36, 0.213],
    [0.43, 0.221],
    [0.48, 0.202],
    [0.525, 0.13],
    [0.534, 0],
  ];
  // Paint the strap in the lathe's UV space so it cannot sink into the
  // cloth when the hips and shoulders twist in opposite directions.
  const width = 512,
    height = 256;
  const pixels = new Uint8Array(width * height * 4);
  for (let v = 0; v < height; v++) {
    const ring = ((v + 0.5) / height) * (jacket.length - 1);
    const i = Math.floor(ring);
    const y = blend(jacket[i][0], jacket[i + 1][0], ring - i);
    const radius = blend(jacket[i][1], jacket[i + 1][1], ring - i);
    const x = Math.min(0.12, (y - 0.29) * 0.62);
    for (let u = 0; u < width; u++) {
      const dx = radius * Math.sin((2 * pi * (u + 0.5)) / width) - x;
      const front = Math.abs(u - width / 2) < 4;
      let color = front ? 0x92321b : y < -0.059 ? 0xd34914 : jacketColor;
      if (y > 0.014 && Math.abs(dx) < 0.016) color = pink;
      if (practice) color = (front && (!paul || y > 0.2)) || y < -0.059 ? trim : jacketColor;
      const offset = (v * width + u) * 4;
      pixels[offset] = color >> 16;
      pixels[offset + 1] = color >> 8;
      pixels[offset + 2] = color;
      pixels[offset + 3] = 255;
    }
  }
  const pattern = new T.DataTexture(pixels, width, height);
  pattern.colorSpace = T.SRGBColorSpace;
  pattern.wrapS = T.RepeatWrapping;
  pattern.generateMipmaps = true;
  pattern.minFilter = T.LinearMipmapLinearFilter;
  pattern.magFilter = T.LinearFilter;
  pattern.needsUpdate = true;
  const coat = garment(hip, spine, jacketColor, jacket, 0.77);
  coat.material = new T.MeshToonMaterial({ map: pattern });
  part(hip, trousers, 0, -0.047, 0, 0.202, 0.128, 0.153);
  const band = new T.CylinderGeometry(1, 1, 1, 32);
  if (paul) {
    // Folded polo collar and a short button placket.
    const box = new T.BoxGeometry();
    for (const side of [-1, 1]) {
      const collar = part(spine, 0xff70b7, 0.061 * side, 0.344, -0.127, 0.099, 0.064, 0.025, box);
      collar.rotation.set(-0.32, -side * 0.4, -side * 0.57);
    }
    for (const y of [0.298, 0.253]) part(spine, cream, 0, y, -0.166, 0.008, 0.008, 0.005);
    part(spine, ink, -0.102, 0.24, -0.146, 0.03, 0.009, 0.005).rotation.z = -0.32;
    part(hip, 0x18171a, 0, -0.061, 0, 0.22, 0.021, 0.175, band);
  } else if (kevin) {
    // A folded hood, wide collar and the two straps of his disc bag.
    part(spine, jacketColor, 0, 0.335, 0.135, 0.202, 0.154, 0.112);
    part(spine, trim, 0, 0.41, 0.095, 0.173, 0.085, 0.103);
    for (const side of [-1, 1]) {
      part(spine, jacketColor, side * 0.08, 0.36, -0.087, 0.066, 0.109, 0.065).rotation.z = -side * 0.65;
      part(spine, trim, side * 0.154, 0.244, -0.09, 0.035, 0.162, 0.043).rotation.z = -side * 0.15;
    }
    part(spine, 0xdb4945, -0.084, 0.205, -0.144, 0.029, 0.029, 0.009);
    part(spine, cream, -0.084, 0.205, -0.153, 0.009, 0.024, 0.003).rotation.z = 0.65;
  } else if (maxi) {
    // Two-tone hood and small reflective chevrons on the left chest.
    part(spine, jacketColor, 0, 0.35, 0.138, 0.199, 0.133, 0.103);
    part(spine, trim, 0, 0.419, 0.137, 0.177, 0.079, 0.085);
    for (const y of [0.224, 0.249])
      part(spine, 0xf4f8ff, -0.092, y, -0.13, 0.043, 0.006, 0.009).rotation.y = 0.4;
  } else if (practice) {
    const box = new T.BoxGeometry();
    part(spine, trim, -0.103, 0.174, -0.144, 0.122, 0.139, 0.028, box);
    part(spine, cream, -0.103, 0.154, -0.161, 0.027, 0.03, 0.004, box);
  } else {
    // A small crossbody bag with a rounded flap and snap.
    const bag = group(hip, -0.151, -0.006, 0.145);
    bag.rotation.set(0.04, -0.56, -0.12);
    function panel(color, w, h, depth, y, z) {
      const shape = new T.Shape();
      shape.moveTo(-w, h);
      shape.lineTo(-w, -h + 0.03);
      shape.quadraticCurveTo(-w, -h, -w + 0.03, -h);
      shape.lineTo(w - 0.03, -h);
      shape.quadraticCurveTo(w, -h, w, -h + 0.03);
      shape.lineTo(w, h);
      shape.closePath();
      part(
        bag,
        color,
        0,
        y,
        z,
        1,
        1,
        1,
        new T.ExtrudeGeometry(shape, { depth, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3 }),
      );
    }
    panel(0xde387b, 0.091, 0.067, 0.059, 0, -0.028);
    panel(pink, 0.093, 0.04, 0.018, 0.028, 0.031);
    part(bag, 0xffdbac, 0, 0.006, 0.059, 0.014, 0.014, 0.005);
  }
  part(spine, skin, 0, 0.402, 0, 0.069, 0.135, 0.075);
  part(spine, trim, 0, 0.37, 0, 0.114, 0.066, 0.108, band);

  // Taper curved locks from a broad root to a fine, swept tip.
  function lock(parent, color, radius, points) {
    const path = new T.CatmullRomCurve3(points.map((point) => V(...point)));
    const geo = new T.TubeGeometry(path, 10, radius, 8);
    const pos = geo.attributes.position;
    for (let row = 0; row <= 10; row++) {
      const t = row / 10;
      const center = path.getPointAt(t);
      const width = 1 - 0.98 * t ** 2;
      for (let i = row * 9; i < row * 9 + 9; i++) {
        const v = V()
          .fromBufferAttribute(pos, i)
          .lerp(center, 1 - width);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geo.computeVertexNormals();
    part(parent, color, 0, 0, 0, 1, 1, 1, geo);
  }
  part(head, skin, 0, 0, 0, 0.127, 0.151, 0.137);
  part(head, skin, 0, -0.054, -0.026, 0.11, 0.111, 0.12);
  part(head, skin, 0, -0.043, -0.146, 0.015, 0.018, 0.019);
  // Follow the chin surface so the smile stays on the face in profile.
  const corner = practice ? V(0.032, -0.098, -0.133) : V(0.03, -0.087, -0.139);
  const smile = new T.QuadraticBezierCurve3(
    V(-corner.x, corner.y, corner.z),
    practice ? V(0, -0.118, -0.134) : V(0, -0.106, -0.14),
    corner,
  );
  const mouth = new T.TubeGeometry(smile, 12, practice ? 0.005 : 0.004, 6);
  part(head, practice ? 0x602c24 : 0x994735, 0, 0, 0, 1, 1, 1, mouth);
  const tail = joint(head, 'ponytail', 0, -0.061, 0.164);
  if (practice) {
    if (paul || kevin) {
      const cap = 0x171822;
      part(head, 0x50382d, 0, 0.013, 0.071, 0.133, 0.077, 0.087);
      part(head, cap, 0, 0.082, 0, 0.154, 0.134, 0.161);
      part(head, cap, 0, 0.074, 0, 0.154, 0.043, 0.162, band);
      part(head, cap, 0, 0.039, -0.178, 0.149, 0.012, 0.122).rotation.x = -0.09;
      part(head, cap, 0, 0.214, 0, 0.015, 0.01, 0.015);
      if (paul) {
        // A small embroidered patch on the front panel.
        part(head, cream, 0, 0.095, -0.161, 0.062, 0.022, 0.005);
        part(head, cap, 0, 0.095, -0.165, 0.052, 0.015, 0.003);
        for (const x of [-0.023, 0, 0.023])
          part(head, cream, x, 0.095, -0.168, 0.008, 0.012, 0.003).rotation.z = -0.38;
      } else {
        // Face the letter out from the front panel, towards local -Z.
        const badge = group(head, 0, 0.094, -0.164);
        badge.name = 'Cap K';
        badge.rotation.y = pi;
        const bar = new T.BoxGeometry();
        part(badge, 0xffffff, -0.021, 0, 0, 0.014, 0.069, 0.005, bar);
        for (const side of [-1, 1]) {
          part(badge, 0xffffff, 0.005, side * 0.015, 0, 0.054, 0.014, 0.005, bar).rotation.z = side * 0.74;
        }
        part(head, ink, 0, -0.013, -0.15, 0.019, 0.005, 0.005);
        part(head, trim, -0.154, 0.062, -0.04, 0.028, 0.072, 0.042, bar);
        part(head, 0x33333c, -0.169, 0.014, -0.036, 0.031, 0.03, 0.037);
      }
    } else if (maxi) {
      const cap = 0x332a2a;
      part(head, cap, 0, 0.073, 0.004, 0.151, 0.14, 0.159);
      part(head, cap, 0, 0.051, 0.006, 0.151, 0.038, 0.16, band);
      part(head, 0x241e21, 0, 0.036, 0.188, 0.122, 0.014, 0.131).rotation.x = 0.12;
      part(head, 0x211d22, 0, 0.212, 0, 0.017, 0.01, 0.017);
      part(head, 0xb38556, 0, 0.058, -0.145, 0.055, 0.034, 0.016);
      part(head, 0x241e21, 0, 0.037, -0.154, 0.064, 0.009, 0.008);
      part(head, 0x987149, 0, -0.003, 0.073, 0.132, 0.079, 0.079);
    } else {
      part(head, partner ? 0x252622 : 0x1e2e55, 0, 0.105, 0.01, 0.15, 0.163, 0.159);
      part(head, partner ? 0x34352d : 0x253760, 0, 0.07, 0.008, 0.157, 0.066, 0.168, band);
    }
    if (partner) {
      // Short blond hair under the cuff, sweeping out at the nape.
      part(head, 0xc09450, 0, 0.014, 0.069, 0.134, 0.071, 0.088);
      for (let i = -3; i <= 3; i++) {
        const x = i * 0.035;
        const z = 0.14 - 4 * x * x;
        lock(head, i % 2 ? 0xe7bf74 : 0xf4d48a, 0.027, [
          [x, 0.046, z],
          [x, -0.008, z + 0.004],
          [x * 1.08 + 0.008, -0.062 + Math.abs(x) * 0.18, z + 0.015],
        ]);
      }
    } else if (!maxi && !kevin && !paul) {
      part(head, ink, 0, -0.012, -0.148, 0.047, 0.009, 0.009);
    }
    for (const side of [-1, 1]) {
      part(head, skin, 0.122 * side, -0.026, 0, 0.023, 0.034, 0.02);
      if (paul) {
        part(head, ink, side * 0.053, -0.021, -0.126, 0.013, 0.019, 0.009);
        part(head, chestnut, side * 0.056, 0.01, -0.125, 0.033, 0.008, 0.009).rotation.z = side * 0.11;
        part(head, chestnut, side * 0.122, 0.02, -0.045, 0.013, 0.033, 0.018);
        continue;
      }
      if (kevin) {
        part(head, ink, 0.053 * side, -0.021, -0.126, 0.012, 0.019, 0.009);
        part(head, chestnut, 0.055 * side, 0.01, -0.125, 0.03, 0.005, 0.008);
        const rim = new T.CatmullRomCurve3([
          V(-0.05, 0.023, 0), V(0, 0.029, 0), V(0.05, 0.023, 0),
          V(0.043, -0.026, 0), V(0, -0.032, 0), V(-0.043, -0.026, 0),
        ], true);
        part(head, 0x211d22, side * 0.061, -0.021, -0.14, 1, 1, 1,
          new T.TubeGeometry(rim, 32, 0.004, 6, true)).rotation.y = -side * 0.22;
        part(head, ink, side * 0.12, -0.006, -0.065, 0.005, 0.006, 0.07).rotation.y = side * 0.14;
        continue;
      }
      if (partner || maxi) {
        part(head, ink, 0.053 * side, -0.021, -0.126, 0.012, 0.02, 0.009);
        lock(head, maxi ? 0xb18855 : 0xe7bf74, 0.022, [
          [0.126 * side, 0.047, -0.046],
          [0.128 * side, 0.017, -0.049],
          [0.119 * side, -0.017, -0.054],
        ]);
        part(head, 0xa8793f, 0.053 * side, 0.008, -0.125, 0.03, 0.006, 0.009);
        continue;
      }
      part(head, ink, 0.062 * side, -0.019, -0.131, 0.061, 0.041, 0.023).rotation.y = -side * 0.31;
      part(head, 0x627387, 0.07 * side, -0.009, -0.151, 0.024, 0.006, 0.004);
      part(head, ink, 0.12 * side, -0.013, -0.058, 0.009, 0.01, 0.071);
    }
  } else {
    part(head, hair, 0, 0.065, 0.013, 0.151, 0.146, 0.164);
    part(head, chestnut, 0, 0.015, 0.067, 0.142, 0.128, 0.117);
    // Side part, long fringe and loose strands framing the ears.
    for (let i = 0; i < 4; i++) {
      const x = i * 0.048;
      lock(head, [hair, light, hair, chestnut][i], 0.04, [
        [0.068 - x * 0.47, 0.16, 0.005],
        [0.05 - x, 0.154, -0.094],
        [0.025 - x, 0.102, -0.143 + x * 0.3],
        [-0.049 - x * 0.72, 0.014 - i * 0.008, -0.15 + x * 0.45],
      ]);
    }
    for (const side of [-1, 1]) {
      const x = (v) => side * v;
      lock(head, hair, 0.044, [
        [x(0.083), 0.139, -0.035],
        [x(0.128), 0.076, -0.082],
        [x(0.128), -0.044, -0.095],
        [x(0.106), -0.253, -0.135],
      ]);
      lock(head, light, 0.019, [
        [x(0.118), 0.113, -0.069],
        [x(0.149), 0.031, -0.085],
        [x(0.143), -0.205, -0.116],
      ]);
      for (let i = 0; i < 3; i++) {
        const a = i * 0.55 + 0.25;
        lock(head, [hair, light, hair][i], 0.031, [
          [x(0.06), 0.16, 0.008],
          [x(0.128 * Math.sin(a)), 0.114, 0.137 * Math.cos(a) + 0.019],
          [x(0.135 * Math.sin(a)), 0.024, 0.15 * Math.cos(a) + 0.014],
          [x(0.024 + i * 0.017), -0.087, 0.166],
        ]);
      }
      part(head, skin, 0.123 * side, -0.027, 0, 0.024, 0.036, 0.021);
      part(head, gold, 0.139 * side, -0.055, 0.008, 0.01, 0.012, 0.011);
      part(head, ink, 0.056 * side, -0.019, -0.126, 0.012, 0.023, 0.009);
      part(head, cream, 0.057 * side, -0.011, -0.134, 0.004, 0.006, 0.004);
      part(head, hair, 0.058 * side, 0.013, -0.124, 0.029, 0.006, 0.008).rotation.z = 0.1 * side;
    }

    part(tail, pink, 0, 0, 0, 0.061, 0.047, 0.048);
    for (let i = -2; i <= 2; i++) {
      lock(tail, [chestnut, hair, light, hair, chestnut][i + 2], 0.046, [
        [i * 0.014, 0, 0.015],
        [i * 0.034, -0.066, 0.068],
        [i * 0.039, -0.19, 0.078],
        [i * 0.03 + 0.018, -0.3 + 0.024 * Math.abs(i), 0.068],
        [i * 0.046 + 0.035, -0.435 + 0.047 * Math.abs(i), 0.106 + i * 0.016],
      ]);
    }
  }
  const legs = [],
    arms = [];
  for (const side of [-1, 1]) {
    const thigh = joint(hip, 'thigh' + side, 0.099 * side, 0, 0);
    const knee = joint(thigh, 'knee' + side, 0, -0.423);
    const ankle = joint(knee, 'ankle' + side, 0, -0.423);
    garment(
      thigh,
      knee,
      trousers,
      [
        [-0.81, 0],
        [-0.81, 0.064],
        [-0.78, 0.068],
        [-0.749, 0.066],
        [-0.723, 0.074],
        [-0.59, 0.082],
        [-0.52, 0.081],
        [-0.481, 0.079],
        [-0.44, 0.084],
        [-0.406, 0.087],
        [-0.364, 0.092],
        [-0.25, 0.098],
        [-0.14, 0.116],
        [-0.052, 0.112],
        [0.02, 0.09],
        [0.043, 0],
      ],
      1.12,
    );
    part(knee, paul ? trousers : 0x22222b, 0, -0.36, 0, 0.069, 0.046, 0.076, band);
    // White low tops with a flat sole, toe cap and laces.
    part(ankle, practice && !paul ? trim : 0xfafafa, 0, 0.009, -0.041, 0.081, 0.082, 0.143);
    part(ankle, practice && !paul ? trim : 0xfafafa, 0, -0.012, -0.143, 0.081, 0.05, 0.088);
    part(ankle, practice && !paul ? ink : 0xe5e6ec, 0, -0.056, -0.061, 0.087, 0.046, 0.176, band);
    for (let j = 0; j < 3; j++)
      part(ankle, 0xe0e3e8, 0, 0.077 - j * 0.013, -0.067 - j * 0.026, 0.048, 0.006, 0.007);
    legs.push({ thigh, knee, ankle });
    const upper = joint(spine, 'shoulder' + side, 0.206 * side, 0.266, 0);
    const elbow = joint(upper, 'elbow' + side, 0, -0.322);
    const wrist = joint(elbow, 'wrist' + side, 0, -0.311);
    const sleeve = garment(
      upper,
      elbow,
      jacketColor,
      [
        [-0.62, 0],
        [-0.62, 0.052],
        [-0.58, 0.061],
        [-0.56, 0.072],
        [-0.51, 0.069],
        [-0.431, 0.08],
        [-0.383, 0.079],
        [-0.334, 0.071],
        [-0.3, 0.077],
        [-0.235, 0.073],
        [-0.14, 0.089],
        [-0.052, 0.096],
        [0.005, 0.089],
        [0.048, 0.075],
        [0.079, 0.046],
        [0.087, 0],
      ],
      1.07,
    );
    if (maxi || paul) {
      const pos = sleeve.geometry.attributes.position;
      const colors = [];
      for (let i = 0; i < pos.count; i++) {
        const stripe = pos.getX(i) * side > 0 && Math.abs(pos.getZ(i)) < 0.045;
        const y = pos.getY(i);
        const polo = y < -0.235 ? skin : y < -0.21 ? trim : jacketColor;
        new T.Color(paul ? polo : stripe ? trim : jacketColor).toArray(colors, 3 * i);
      }
      sleeve.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      sleeve.material = new T.MeshToonMaterial({ vertexColors: true });
    }
    if (!paul) part(elbow, trim, 0, -0.285, 0, 0.058, 0.052, 0.061, band);
    else if (side === -1) part(elbow, 0xffffff, 0, -0.272, 0, 0.059, 0.018, 0.062, band);
    part(wrist, skin, 0, -0.029, 0, 0.039, 0.065, 0.035);
    for (let k = 0; k < 4; k++) part(wrist, skin, (k - 1.5) * 0.017, -0.079, 0, 0.01, 0.034, 0.014);
    part(wrist, skin, -side * 0.032, -0.031, -0.027, 0.017, 0.045, 0.018);
    arms.push({ upper, elbow, wrist });
  }

  const [left, right] = arms;
  function placeFoot({ thigh, knee, ankle }, side, foot, inv) {
    const target = foot.sub(hip.position).applyQuaternion(inv);
    solve(thigh, knee, target, V(side * 0.34, 0, -1), 0.423, 0.423);
    ankle.quaternion.copy(knee.quaternion).invert().multiply(thigh.quaternion.clone().invert()).multiply(inv);
  }

  // Staggered putt. The legs start moving before the disc rises from the
  // front thigh. Keep the arm on the basket line through the wrist pop.
  function puttPose(origin, yaw, settings, idle, charge, time, hand) {
    const load = blend(ease(charge / 0.48), 1, ease(time / 0.12));
    // Hold the finish for a beat, then settle the rear foot and lower the arms.
    const recover = ease((time - RELEASE - 1.1) / 0.6);
    const transfer = ease((time - 0.105) / 0.32);
    const shift = transfer * (1 - recover);
    const lift = ease((time - 0.22) / 0.29) * (1 - recover);
    const finish = T.MathUtils.clamp((time - RELEASE) / 0.12, 0, 1);
    const depth = 0.68 + 0.32 * charge;
    const rock = load * (1 - transfer);
    const side = (settings.straddle?.side || 0) * root.scale.x;
    root.translateX(root.scale.x * (side ? -side * 0.22 : -0.235));
    root.translateZ(side ? 0.82 : 1.095);
    hip.position.set(
      0.035 * shift - 0.025 * rock,
      0.868 - 0.088 * rock * depth + 0.047 * shift + 0.003 * Math.sin(idle * 2.5),
      0.01 + 0.086 * rock * depth - 0.23 * shift,
    );
    if (side) hip.position.set(side * 0.07 * shift, 0.79 - 0.08 * rock + 0.025 * shift, -0.09 * shift);
    hip.rotation.y = side ? 0 : 0.28 + 0.07 * shift;
    const bend = 0.12 + 0.18 * rock + (0.19 + 0.07 * depth) * shift;
    spine.rotation.set(-bend, 0.09 + 0.09 * shift, -0.04 * shift, 'ZXY');
    head.rotation.set(bend + (settings.pitch * pi) / 220, -0.38 - 0.13 * shift, 0.04 * shift);
    tail.rotation.set(-0.21 - 0.14 * rock + 0.1 * Math.sin(idle * 2.7), 0, 0.09 * Math.sin(idle * 2.1));
    const inv = hip.quaternion.clone().invert();
    if (side) {
      spine.rotation.z = -side * (0.19 + 0.12 * shift);
      spine.rotation.y = 0;
      head.rotation.y = 0;
      head.rotation.z = -spine.rotation.z;
      for (const sign of [-1, 1]) {
        placeFoot(legs[sign === 1 ? 1 : 0], sign, V(sign * 0.43, 0.088, 0), inv);
      }
    } else {
      placeFoot(legs[1], 1, V(0.14, 0.088, -0.25), inv);
      const kick = lift * (0.165 + 0.145 * charge);
      placeFoot(legs[0], -1, V(-0.14, 0.088 + kick, 0.25 + kick * 0.52), inv);
      legs[0].ankle.rotateY(0.55);
      legs[0].ankle.rotateX(-lift * 0.91);
    }
    left.upper.rotation.set(-0.24 - 0.19 * shift, 0, -0.14);
    left.elbow.rotation.set(1.52 - 0.14 * shift, 0, 0.24);

    // Sight along the disc, lower it inside the knee, then accelerate up
    // and out. The hand keeps rising after the disc enters the simulation.
    const swing = T.MathUtils.clamp((time - 0.14) / (RELEASE - 0.14), 0, 1);
    const arc = swing * swing;
    const line = V(0.025, 1.49, 0.33).lerp(V(-0.155, 0.84 - 0.16 * charge, 0.79), load);
    line.y -= 0.13 * Math.sin(pi * load);
    line.lerp(V(0, 1.36, 0), arc);
    line.x -= 0.045 * Math.sin(pi * swing);
    line.z += 0.065 * Math.sin(pi * swing);
    line.addScaledVector(V(0.018, 0.225, -0.05), 1 - (1 - finish) ** 2);
    line.x *= root.scale.x;
    const local = spine.worldToLocal(line.applyAxisAngle(V(0, 1, 0), yaw).add(origin));
    solve(right.upper, right.elbow, local, V(1, -0.68, 0.32), 0.322, 0.405);
    // Open the hand toward the chains after separation.
    if (finish > 0) {
      const fingers = V(0, 0.72, -1)
        .normalize()
        .applyAxisAngle(V(0, 1, 0), yaw);
      // Include the reflection when converting the follow-through to elbow space.
      right.elbow.updateWorldMatrix(true, false);
      const localDirection = fingers.transformDirection(right.elbow.matrixWorld.clone().invert());
      right.wrist.quaternion.slerp(new T.Quaternion().setFromUnitVectors(down, localDirection), ease(finish));
    }
    if (recover > 0) {
      for (const [arm, sign] of [[left, -1], [right, 1]]) {
        const upper = arm.upper.quaternion.clone();
        const elbow = arm.elbow.quaternion.clone();
        solve(arm.upper, arm.elbow, V(sign * 0.29, -0.386, -0.085), V(sign * 0.7, -0.25, 1), 0.322, 0.405);
        arm.upper.quaternion.slerp(upper, 1 - recover);
        arm.elbow.quaternion.slerp(elbow, 1 - recover);
      }
      right.wrist.quaternion.slerp(new T.Quaternion(), recover);
    }
    right.wrist.localToWorld(hand.set(0, -0.094, 0));
  }

  let stance = 0;
  function pose(origin, yaw, settings, idle, charge, time, hand, delta) {
    right.wrist.quaternion.identity();
    // Mirror the rig and its world-space targets around the release line.
    root.scale.x = throwSide;
    root.position.copy(origin);
    root.rotation.y = yaw;
    if (settings.style === 'PUTT') {
      stance = 0;
      return puttPose(origin, yaw, settings, idle, charge, time, hand);
    }
    const fore = isForehand(settings.style);
    stance = T.MathUtils.damp(stance, fore ? 1 : 0, 14, delta);
    const [flex, offFlex, rightKnee, leftKnee, spread, wristHeight, elbowOut] = sample(fore, charge, time);
    const drive = ease(time / RELEASE);
    const wind = charge * (1 - drive);
    const follow = ease((time - RELEASE) / 0.39);
    const lean = (throwSide * settings.lean * pi) / 180;
    const strength = 0.52 + (0.48 * settings.power) / 100;
    root.translateX(-0.52 * throwSide);
    // In the throwing frame forward is -Z. A positive turn points the
    // chest left, putting a right-handed backhand's throwing shoulder forward.
    const back = 1 - stance;
    root.translateX(0.19 * back * throwSide);
    root.translateZ(0.91 * back);
    const footSide = 1 - 2 * stance;
    // The plant foot skids first, then the knees absorb the drop and recover.
    const skid = settings.slip ? ease((time - 0.32) / 0.15) * (1 - ease((time - 0.59) / 0.36)) : 0;
    const stumble = settings.slip ? ease((time - RELEASE) / 0.16) * (1 - ease((time - 0.56) / 0.42)) : 0;
    const crouch = 0.09 * stumble + 0.044 * (leftKnee + rightKnee);
    const plant = ease(time / (RELEASE * 0.63));
    const uncoil = ease((time - 0.07) / 0.46);
    const turnBack = 1.27 + 0.98 * charge * (1 - uncoil) - 1.37 * uncoil - 0.88 * follow;
    const turnFore = -0.31 - 1.04 * charge * (1 - uncoil) + 1.18 * uncoil + 0.48 * follow;
    const twist = blend(turnFore, turnBack, back);
    const pelvis = blend(
      -0.16 - 0.5 * wind + 0.69 * plant + 0.32 * follow,
      1.13 + 0.29 * wind - 0.69 * plant - 0.97 * uncoil,
      back,
    );
    hip.position.set(
      footSide * (0.054 * plant - 0.046 * wind),
      0.885 - crouch + 0.004 * Math.sin(idle * 2.5),
      0.04 + 0.085 * wind - 0.12 * plant - 0.065 * stumble,
    );
    hip.rotation.y = pelvis;
    spine.rotation.set(
      -0.11 - 0.09 * wind - 0.12 * drive - stance * 0.11 - 0.21 * stumble,
      twist - pelvis,
      -lean - 0.13 * stance,
      'ZXY',
    );
    head.rotation.set(
      0.086 + (settings.pitch * pi) / 220,
      T.MathUtils.clamp(-twist * 0.72, -1.04, 1.04),
      0.64 * lean,
    );
    tail.rotation.set(
      -0.19 + 0.13 * Math.sin(idle * 2.7) - 0.44 * wind,
      0.32 * Math.sin(idle * 1.8),
      -0.29 * drive + 0.15 * Math.sin(idle * 2.1),
    );

    // Place feet in the tee's frame, compensating for pelvic rotation.
    const inv = hip.quaternion.clone().invert();
    legs.forEach(({ ankle }, i) => {
      const side = i * 2 - 1;
      const trail = side * footSide < 0;
      const lift = trail ? 0.3 * strength * follow : 0;
      const foot = V(
        side * (0.244 - 0.106 * back) + lift * side,
        0.088 + lift,
        -side * footSide * (0.178 + 0.084 * back) + lift * 0.47,
      );
      if (!trail) {
        foot.z -= 0.14 * skid;
        foot.x += side * 0.055 * skid;
      }
      placeFoot(legs[i], side, foot, inv);
      ankle.rotateY(-side * 0.17 + back * (1.15 - 0.95 * follow) + stance * pelvis * 0.58);
      ankle.rotateX(-lift * 2.1);
    });
    left.upper.rotation.set(0.17 + 0.62 * stance - 0.56 * drive, 0, -0.26 - 0.65 * wind - 0.4 * follow);
    left.elbow.rotation.set(offFlex * 0.73, 0, 0);
    // Convert the measured shoulder / elbow flexion to a wrist target, then
    // constrain the last part of the reach to the physics release position.
    const reach = Math.sqrt(0.322 ** 2 + 0.405 ** 2 + 2 * 0.322 * 0.405 * Math.cos(flex));
    const target = V(blend(0.25, 0.48, stance) + elbowOut * 0.36, wristHeight - 0.015, -0.38);
    target.normalize().multiplyScalar(reach);
    const toSpine = (x, y, z) =>
      spine
        .worldToLocal(
          V(throwSide * x, y, z)
            .applyAxisAngle(V(0, 1, 0), yaw)
            .add(origin),
        )
        .sub(right.upper.position);
    const release = toSpine(0, 1.36, 0);
    const pole = V(0.65 + spread, -1, 0.43);
    const sidearm = target
      .clone()
      .lerp(toSpine(0.18, 1.37 + wristHeight, 0.46), wind)
      .lerp(release, drive)
      .lerp(toSpine(-0.95, 1.42, -0.49), follow);
    // Reach back on the left rail, move the elbow downfield first,
    // then extend from the chest. Pull-through accelerates into release.
    const pull = ease(time / (RELEASE * 0.64));
    const extend = T.MathUtils.clamp((time / RELEASE - 0.6) / 0.4, 0, 1);
    const height = 1.32 - 0.11 * wind - 0.18 * lean;
    const line = toSpine(-0.71, height, 0.78)
      .lerp(toSpine(-0.85, height, 1.61), charge)
      .lerp(toSpine(-0.67, 1.31 - 0.18 * lean, 0.81), pull)
      .lerp(release, extend * extend);
    // Sweep the extended arm around the planted shoulder after release.
    // A straight chord here would fold the elbow back against the ribs.
    if (time > RELEASE) {
      const arc = Math.min((time - RELEASE) / 0.31, 1);
      const a = (1 - (1 - arc) ** 2) * 1.96;
      line.copy(toSpine(0.57 * Math.sin(a), 1.36 + 0.12 * Math.sin(a), 0.7 * (1 - Math.cos(a))));
    }
    target.copy(sidearm).lerp(line, back);
    // In the pocket the elbow is ahead of the wrist and away from the ribs.
    const forward = toSpine(-0.76, 1.29, 0.08).sub(toSpine(-0.33, 1.36, 0.9));
    pole.lerp(forward, back * (1 - follow));
    solve(right.upper, right.elbow, target.add(right.upper.position), pole, 0.322, 0.405);
    right.wrist.localToWorld(hand.set(0, -0.094, 0));
  }

  // Travel in the rig's forward direction (-Z). Each heel stays planted for
  // half a stride, then follows a lifted return arc while the other leg bears weight.
  function walk(position, heading, stride, gait, sit, cuddle, idle, reach = null) {
    root.scale.x = reach ? throwSide : 1;
    root.position.copy(position);
    root.rotation.y = heading;
    const wave = Math.sin(stride) * gait;
    const bounce = Math.sin(stride * 2) * gait;
    hip.position.set(0.026 * wave, blend(0.869 + 0.018 * bounce, 0.611, sit), 0);
    hip.rotation.set(0, 0.09 * wave, 0);
    const fold = Math.sin(pi * sit);
    spine.rotation.set(
      -0.06 - 0.4 * fold + 0.08 * sit + 0.012 * Math.sin(idle * 2),
      -0.18 * wave - 0.09 * cuddle,
      0.04 * wave - 0.115 * cuddle,
    );
    head.rotation.set(
      -0.04 + 0.23 * fold - 0.26 * sit + 0.08 * cuddle,
      0.085 * wave + 0.14 * cuddle,
      -0.1 * cuddle,
    );
    tail.rotation.set(-0.18 + 0.085 * bounce, 0, 0.21 * wave + 0.07 * Math.sin(idle * 2));
    if (reach) {
      hip.position.y -= 0.39 * reach.amount;
      hip.position.z += 0.12 * reach.amount;
      spine.rotation.x -= 1.04 * reach.amount;
      head.rotation.x += 0.3 * reach.amount;
    }
    const inv = hip.quaternion.clone().invert();
    for (let i = 0; i < 2; i++) {
      const side = i * 2 - 1;
      const phase = (stride / pi + i) % 2;
      const lift = phase > 1 ? Math.sin(pi * (phase - 1)) : 0;
      const step = phase < 1 ? phase : 1 - ease(phase - 1);
      placeFoot(
        legs[i],
        side,
        V(side * 0.122, 0.088 + 0.116 * lift * gait, (step - 0.5) * 0.545 * gait - 0.52 * sit),
        inv,
      );
      legs[i].ankle.rotateX(-lift * gait * 0.36);
      const arm = arms[i];
      arm.wrist.quaternion.identity();
      const target = V(side * 0.29, -0.386 + 0.052 * fold, -side * 0.25 * Math.cos(stride) * gait - 0.085);
      target.lerp(V(side * 0.127, -0.052, -0.34), sit);
      if (reach && side === (reach.arm ?? 1))
        target.lerp(spine.worldToLocal(reach.target.clone()), reach.amount);
      solve(arm.upper, arm.elbow, target, V(side * 0.7, -0.25, 1), 0.322, 0.405);
    }
  }
  function reach(side, point, amount = 1) {
    const arm = side === 1 ? right : left;
    const grip = arm.wrist.localToWorld(V(0, -0.094, 0)).lerp(point, amount);
    const target = spine.worldToLocal(grip);
    solve(arm.upper, arm.elbow, target, V(side * 0.78, -0.52, 0.4), 0.322, 0.405);
  }
  return Object.assign(pose, { walk, root, reach, throwSide });
}
