import { alpineScatter, noise } from './alpineScatter';
import { districtScene } from './erikslundScene';
import { floorColor, forestFloor, forestMeshes, woodland } from './tabyLandscape';
import * as T from 'three';
import { center, ground, width, randomStream, clamp } from './course';

const tau = Math.PI * 2;
function paint(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function groundMesh(h) {
  // Keep terrain past both ends of long holes, including the final bench.
  const length = Math.max(530, h.z + 160);
  const mesh = h.height
    ? new T.PlaneGeometry(400, 440, 400, 440)
    : new T.PlaneGeometry(420, length, 280, Math.ceil(length / 1.5));
  mesh.rotateX(-Math.PI / 2);
  const p = mesh.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = -p.getZ(i) + (h.height ? Math.round(h.z / 2) : h.z / 2);
    p.setXYZ(i, x, ground(h, x, z), -z);
  }
  return mesh;
}

function terrain(scene, h, rand, physics, track) {
  const turf = paint(512, 512, (ctx, w) => {
    ctx.fillStyle = '#edf4d1';
    ctx.fillRect(0, 0, w, w);
    for (let i = 0; i < 50000; i++) {
      const x = rand() * w,
        y = rand() * w;
      ctx.fillStyle = rand() > 0.5 ? '#7296542b' : '#fffed943';
      ctx.fillRect(x, y, rand() * 2, rand() * 8);
    }
  });
  turf.wrapS = turf.wrapT = T.RepeatWrapping;
  turf.repeat.set(52, 66);
  const mesh = groundMesh(h);
  const p = mesh.attributes.position;
  const colors = [];
  const inner = new T.Color([0x98c74d, 0xb9bf58, 0x80bd62][h.theme]);
  const outer = new T.Color([0x62903d, 0x999444, 0x58854c][h.theme]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = -p.getZ(i);
    if (h.height) {
      colors.push(...floorColor(h, x, z, noise).toArray());
      continue;
    }
    const d = Math.abs(x - center(h, z));
    const rough = clamp((d - width(h, z) + 4 + noise(x / 4, z / 4) * 3) / 4, 0, 1);
    const mix = noise(x / 13, z / 10) * 0.39 + noise(x / 2, z / 2) * 0.17;
    const color = inner
      .clone()
      .lerp(outer, rough)
      .multiplyScalar(0.66 + mix + 0.08 * Math.cos(x * 0.7 + z * 0.28));
    if (h.width <= 11) {
      const trail = 1 - clamp((d - 1.65 + noise(x / 6, z / 7) * 2) / 2, 0, 1);
      color.lerp(new T.Color(0xb99b72), trail * (0.5 + 0.45 * noise(x / 4, z / 6)));
    }
    if (h.bedrock?.(x, z)) color.set(0x85817b).multiplyScalar(0.62 + mix);
    colors.push(...color.toArray());
  }
  mesh.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  mesh.computeVertexNormals();
  const land = new T.Mesh(mesh, new T.MeshStandardMaterial({ map: turf, vertexColors: true, roughness: 1 }));
  land.receiveShadow = true;
  scene.add(land);
  track?.terrain(land);
  physics?.terrain(mesh);

  if (h.height) return;
  // Fractal alpine skyline, with exposed stone and snow accumulating on high slopes.
  const ridges = new T.PlaneGeometry(1, 1, 520, 48);
  const pos = ridges.attributes.position,
    tones = [];
  for (let i = 0; i < pos.count; i++) {
    const a = (pos.getX(i) + 0.5) * tau;
    const t = pos.getY(i) + 0.5;
    const r = Math.max(210, h.z / 2 + 20) + t * 240;
    const x = Math.cos(a) * r,
      z = Math.sin(a) * r;
    const n =
      noise(x / 90, z / 90) * 0.55 +
      noise(x / 38, z / 38) * 0.24 +
      noise(x / 13, z / 13) * 0.13 +
      noise(x / 5, z / 5) * 0.08;
    const y = -32 + Math.sin(t * Math.PI) * (53 + Math.abs(n - 0.25) * 175);
    const c = new T.Color(0x275c63).lerp(new T.Color(0x627385), clamp((y - 5) / 60, 0, 1));
    c.lerp(new T.Color(0xc4dbe0), clamp((y - 88 + noise(x / 14, z / 14) * 28) / 17, 0, 1));
    tones.push(...c.toArray());
    pos.setXYZ(i, x, y, z - h.z / 2);
  }
  ridges.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
  ridges.computeVertexNormals();
  scene.add(
    new T.Mesh(
      ridges,
      new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, flatShading: true }),
    ),
  );
}

export function landscape(scene, h, physics, sightline, track) {
  const rand = randomStream(1678 + h.id);
  terrain(scene, h, rand, physics, track);
  const dummy = new T.Object3D();
  function instances(geo, mat, items, place, shadow = true) {
    const batch = new T.InstancedMesh(geo, mat, items.length);
    items.forEach((item, i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      const tint = place(item, dummy, i);
      dummy.updateMatrix();
      batch.setMatrixAt(i, dummy.matrix);
      if (tint) batch.setColorAt(i, tint);
    });
    batch.receiveShadow = true;
    batch.castShadow = shadow;
    track?.instances(batch, items);
    scene.add(batch);
    return batch;
  }
  const grass = [],
    blooms = [];
  if (h.height) {
    // Only remove foreground occluders. The actual obstacles and shadows stay put.
    woodland(
      h,
      (geo, mat, ...args) => {
        mat.clippingPlanes = [sightline];
        return instances(geo, mat, ...args);
      },
      paint,
      rand,
      noise,
    );
    forestFloor(h, rand, grass, blooms);
    districtScene(scene, h, instances, paint);
  } else {
    alpineForest(h, physics, rand, instances, grass, blooms, track);
  }
  return undergrowth(scene, h, rand, instances, grass, blooms);
}

function alpineForest(h, physics, rand, instances, grass, blooms, track) {
  // Tapered trunks with fluted roots. All trees share the same sculpted mesh.
  const bark = paint(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#95876b';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 890; i++) {
      const x = rand() * w,
        y = rand() * h;
      ctx.fillStyle = rand() < 0.58 ? '#40373934' : '#ffe89d32';
      ctx.fillRect(x, y, 1 + rand() * 6, 8 + rand() * 96);
    }
    const moss = ctx.createLinearGradient(0, h * 0.64, 0, h);
    moss.addColorStop(0, '#7fa42800');
    moss.addColorStop(1, '#87a537ab');
    ctx.fillStyle = moss;
    ctx.fillRect(0, 0, w, h);
  });
  const oak = new T.CylinderGeometry(0.27, 1, 1, 23, 12);
  const op = oak.attributes.position;
  for (let i = 0; i < op.count; i++) {
    const t = op.getY(i) + 0.5,
      angle = Math.atan2(op.getZ(i), op.getX(i));
    const r =
      1 + 0.095 * Math.sin(angle * 7 + t * 3) + Math.exp(-t * 14) * (0.82 + 0.44 * Math.sin(angle * 5));
    op.setXYZ(i, op.getX(i) * r + 0.21 * Math.sin(t * 7), t - 0.5, op.getZ(i) * r);
  }
  oak.computeVertexNormals();
  const wood = new T.MeshLambertMaterial({ map: bark });
  instances(oak, wood, h.trees, (t, m) => {
    m.position.set(t.x, t.base + t.height * 0.325 - 0.23, -t.z);
    m.scale.set(t.radius, t.height * 0.65, t.radius);
    m.rotation.y = t.x;
    return new T.Color(0xa79d8f);
  });
  const up = new T.Vector3(0, 1, 0);
  const forks = [],
    crowns = [];
  for (const t of h.trees) crowns.push([t.x, t.base + t.height * 0.8, -t.z, t.crown * 0.83, t.objectId]);
  for (const b of h.branches) {
    const start = new T.Vector3(b.x, b.y, -b.z),
      end = start.clone().add(new T.Vector3(b.dx, b.dy, -b.dz));
    const elbow = start.clone().lerp(end, 0.59);
    elbow.y -= b.dy * 0.18;
    forks.push([start, elbow, b.radius * 1.18, b.objectId], [elbow, end, b.radius * 0.72, b.objectId]);
    crowns.push([end.x, end.y, end.z, 1.45 + Math.abs(b.dy) * 0.41, b.objectId]);
  }
  instances(new T.CylinderGeometry(0.59, 1.15, 1, 8), wood, forks, ([a, b, r], m) => {
    const dir = b.clone().sub(a);
    m.position.lerpVectors(a, b, 0.5);
    m.scale.set(r, dir.length() + r * 0.4, r);
    m.quaternion.setFromUnitVectors(up, dir.normalize());
    return new T.Color(0xaca391);
  });
  // Paint clusters of differently lit leaves onto a lumpy crown, with a
  // second layer of cutout leaf silhouettes breaking the contour.
  const leavesMap = paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#b6cf98';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 5800; i++) {
      ctx.fillStyle = ['#37673b49', '#fff9977a', '#daed886b', '#174e4442'][i % 4];
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 3 + rand() * 9, 2 + rand() * 4, rand() * 3, 0, tau);
      ctx.fill();
    }
  });
  const crown = new T.SphereGeometry(1, 13, 9);
  const cp = crown.attributes.position;
  for (let i = 0; i < cp.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(cp, i);
    v.multiplyScalar(0.86 + noise(v.x * 3 + v.y, v.z * 3) * 0.31);
    cp.setXYZ(i, v.x, v.y, v.z);
  }
  const palette = [
    [0x78b946, 0x559f42, 0x95c841, 0x47955a],
    [0xdba842, 0xffbf43, 0xaaba35, 0xbf7142],
    [0x55a44a, 0x8ebe57, 0x429770, 0x86ad36],
  ][h.theme];
  const hues = crowns.map(() => new T.Color(palette[Math.floor(rand() * 4)]));
  instances(crown, new T.MeshLambertMaterial({ map: leavesMap }), crowns, ([x, y, z, r], m, i) => {
    m.position.set(x, y, z);
    m.rotation.y = y;
    m.scale.set(r, r * 0.72, r * 0.94);
    return hues[i];
  });
  const sprig = paint(128, 128, (ctx, w, h) => {
    for (let i = 0; i < 32; i++) {
      const a = i * 2.4,
        r = rand() * 51;
      ctx.fillStyle = i % 3 ? '#e4f5c3' : '#fdffb2';
      ctx.beginPath();
      ctx.ellipse(64 + r * Math.cos(a), 64 + r * Math.sin(a), 10, 5, a, 0, tau);
      ctx.fill();
    }
  });
  const spray = new T.PlaneGeometry(1, 1);
  for (let i = 0; i < 4; i++) spray.attributes.normal.setXYZ(i, 0, 1, 0);
  const edgeLeaves = crowns.flatMap((_, i) => Array(27).fill(i));
  const edges = instances(
    spray,
    new T.MeshLambertMaterial({ map: sprig, alphaTest: 0.42, side: T.DoubleSide }),
    edgeLeaves,
    (i, m, j) => {
      const [x, y, z, r] = crowns[i],
        a = j * 2.4,
        b = rand() * 1.4 - 0.52;
      m.position.set(
        x + Math.sin(a) * r * 0.98 * Math.cos(b),
        y + r * 0.72 * Math.sin(b),
        z + Math.cos(a) * r * 0.98 * Math.cos(b),
      );
      m.rotation.set(-b * 0.4, rand() * 1.7 - 0.85, a);
      m.scale.setScalar(0.49 * r);
      return hues[i].clone().multiplyScalar(0.74 + b * 0.42);
    },
    false,
  );
  track?.edges(edges, edgeLeaves, crowns);
  // Mottled leaf edges track the canopy color instead of flat dark outlines.
  const shrubs = h.trees.filter((t, i) => i % 6 === 0);
  instances(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ map: leavesMap }),
    shrubs.flatMap((t) => [t, t, t, t, t]),
    (t, m, i) => {
      const x = t.x - Math.sign(t.x - center(h, t.z)) * 1.4;
      if (i % 5 === 0) physics?.shrub(x, t.base + 0.5, t.z, 1);
      m.position.set(
        x + 0.6 * Math.cos(i * 2.4),
        t.base + 0.35 + 0.14 * (i % 4),
        -t.z + 0.6 * Math.sin(i * 2.4),
      );
      m.scale.set(0.56, 0.64, 0.62);
      return new T.Color(h.theme === 1 ? 0x8c793b : 0x719945).multiplyScalar(0.8 + 0.3 * (i % 3));
    },
  );
  // Hand-placed bushes use the course brush sensors, independent of nearby oaks.
  if (h.brush?.length) {
    instances(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial({ map: leavesMap }),
      h.brush.flatMap(b => [b, b, b, b, b]),
      ({ x, y, z, r }, m, i) => {
        const a = (i % 5) * tau / 5;
        m.position.set(x + r * 0.46 * Math.cos(a), y + r * (0.38 + 0.13 * Math.sin(2 * a)), -z + r * 0.46 * Math.sin(a));
        m.scale.set(0.63 * r, 0.73 * r, 0.6 * r);
        return new T.Color(h.theme === 1 ? 0xc89535 : 0x76a941).multiplyScalar(0.9 + 0.18 * Math.cos(a));
      },
    );
  }
  const clearing = (x, z) => h.id === 8 && Math.hypot(x - h.x - 12, z - h.z - 9.5) < 4.8;
  const stones = alpineScatter(h, grass, blooms);
  const stone = new T.IcosahedronGeometry(1, 2);
  const points = stone.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const v = new T.Vector3().fromBufferAttribute(points, i);
    v.multiplyScalar(0.8 + noise(v.x * 3, v.z * 3) * 0.36);
    points.setXYZ(i, v.x, v.y, v.z);
  }
  stone.computeVertexNormals();
  instances(
    stone,
    new T.MeshStandardMaterial(),
    h.stones || stones,
    ({ x, y, z, r }, m) => {
      m.position.set(x, y, -z);
      m.scale.set(r, 0.7 * r, 0.84 * r);
      if (!h.stones) physics?.stone(x, y, z, r);
      m.rotation.y = x;
      return new T.Color(0x8d8c84).multiplyScalar(0.52 + rand() * 0.65);
    },
  );
  // Blend the green into a meadow beyond the pin, thinning toward the woods.
  const meadow = randomStream(8317 + h.id);
  for (let i = 0; i < 9500; i++) {
    const depth = 5 + meadow() * 60;
    const offset = (meadow() - 0.5) * 60;
    const x = h.x + offset;
    const z = h.z + depth;
    const edge = Math.max(depth - 40, (Math.abs(offset) - 20) * 2.5);
    if (meadow() < edge / 25) continue;
    const short = clearing(x, z) || depth < 13 + noise(x / 5, z / 5) * 10;
    const item = { x, y: ground(h, x, z), z, short };
    grass.push(item);
    if (!short && meadow() < 0.025) blooms.push(item);
  }
}
function undergrowth(scene, h, rand, instances, grass, blooms) {
  const blades = [];
  for (let i = 0; i < 9; i++) {
    const x = rand() - 0.5,
      z = rand() - 0.5;
    blades.push(x, 0, z, x + 0.068, 0, z, x * 1.35 + 0.14, 0.4 + rand() * 0.72, z * 1.4);
  }
  const tuft = new T.BufferGeometry();
  tuft.setAttribute('position', new T.Float32BufferAttribute(blades, 3));
  tuft.computeVertexNormals();
  const fade = [];
  for (let i = 0; i < blades.length / 3; i++) {
    tuft.attributes.normal.setXYZ(i, 0, 1, 0);
    fade.push(...(i % 3 === 2 ? [1, 1, 0.85] : [0.49, 0.68, 0.52]));
  }
  tuft.setAttribute('color', new T.Float32BufferAttribute(fade, 3));
  const wind = { value: 0 };
  const grassMaterial = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true });
  grassMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = wind;
    shader.uniforms.windVelocity = { value: new T.Vector2(h.wind?.x ?? 0, -(h.wind?.z ?? 0)) };
    shader.vertexShader =
      'uniform float breeze; uniform vec2 windVelocity;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float phase=dot(instanceMatrix[3].xz,vec2(.34,.68));
      // Rotate the breeze into each randomly oriented tuft's local frame.
      vec2 bend = vec2(dot(instanceMatrix[0].xz,windVelocity),dot(instanceMatrix[2].xz,windVelocity));
      transformed.xz+=position.y*bend*(.08+.035*sin(breeze*1.4+phase));
      transformed.x+=position.y*.105*sin(breeze*.94+phase);
      transformed.z+=position.y*.026*cos(breeze*1.13+phase*.66);
    `,
      );
  };
  instances(
    tuft,
    grassMaterial,
    grass,
    ({ x, y, z, short }, m) => {
      m.position.set(x, y - 0.025, -z);
      m.rotation.y = 0.65 * Math.sin(x * 0.53 + z * 0.22) + rand() * 0.87;
      m.scale.set(0.82, short ? 0.075 + rand() * 0.124 : 0.21 + rand() * 0.43, 0.8);
      return new T.Color(
        h.height ? (short ? 0xbaca56 : 0x729e3c) : short ? 0xbfe966 : 0xa6d649,
      ).multiplyScalar(0.69 + rand() * 0.48);
    },
    false,
  );
  // Small wildflower clusters on stems, repeated at the forest edge.
  instances(
    new T.CylinderGeometry(0.004, 0.008, 1, 4),
    new T.MeshLambertMaterial({ color: 0x637438 }),
    blooms,
    ({ x, y, z }, m) => {
      m.position.set(x, y + 0.14, -z);
      m.scale.y = 0.33;
    },
    false,
  );
  const petals = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const tip = (r, d, y) => [r * Math.sin(a + d), y, r * Math.cos(a + d)];
    petals.push(
      0,
      0,
      0,
      ...tip(0.72, -0.52, 0.26),
      ...tip(1, 0, 0.46),
      0,
      0,
      0,
      ...tip(1, 0, 0.46),
      ...tip(0.72, 0.52, 0.26),
    );
  }
  const bloom = new T.BufferGeometry();
  bloom.setAttribute('position', new T.Float32BufferAttribute(petals, 3));
  bloom.computeVertexNormals();
  instances(
    bloom,
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    blooms,
    ({ x, y, z }, m) => {
      m.position.set(x, y + 0.3, -z);
      m.rotation.set(rand() * 0.97, rand(), rand() - 0.5);
      m.scale.setScalar(0.052 + rand() * 0.037);
      return new T.Color(h.island ? 0xffd42b : [0xffb51b, 0xfffce2, 0x9ecaff][Math.floor(rand() * 3)]);
    },
    false,
  );
  instances(
    new T.IcosahedronGeometry(0.022),
    new T.MeshBasicMaterial({ color: 0xffdf65 }),
    blooms,
    ({ x, y, z }, m) => {
      m.position.set(x, y + 0.31, -z);
    },
    false,
  );

  // Ferns in the shade, with paired leaflets following each curved stem.
  const leaves = [];
  for (let j = 0; j < 8; j++) {
    const a = j * 2.4;
    const frond = (t, k) => [
      Math.cos(a) * t * 0.56 - Math.sin(a) * k,
      Math.sin(t * 2.3) * 0.47,
      Math.sin(a) * t * 0.56 + Math.cos(a) * k,
    ];
    for (let i = 1; i <= 9; i++) {
      const t = i * 0.1;
      for (const sign of [-1, 1]) {
        leaves.push(...frond(t, 0), ...frond(t + 0.14, sign * (1.18 - t) * 0.13), ...frond(t + 0.11, 0));
      }
    }
  }
  const fern = new T.BufferGeometry();
  fern.setAttribute('position', new T.Float32BufferAttribute(leaves, 3));
  fern.computeVertexNormals();
  instances(
    fern,
    new T.MeshLambertMaterial({ side: T.DoubleSide }),
    grass.filter((g, i) => !g.short && i % 18 === 0),
    ({ x, y, z }, m) => {
      m.position.set(x, y - 0.08, -z);
      m.scale.setScalar(0.6 + rand() * 1.35);
      m.rotation.y = x;
      return new T.Color(h.theme === 1 ? 0xa5913b : 0x628439).multiplyScalar(0.78 + rand() * 0.65);
    },
    false,
  );
  // A light scatter of drifting seeds catches the sun above the grass.
  const motes = Array.from({ length: 540 }, () => {
    const z = rand() * (h.z + 30) - 10,
      x = center(h, z) + rand() * 34 - 17;
    return [x, ground(h, x, z) + 0.48 + rand() * 4, z];
  });
  const seedGeometry = new T.BufferGeometry();
  const centers = new T.Float32BufferAttribute(new Float32Array(3 * motes.length), 3);
  seedGeometry.setAttribute('position', centers);
  const seeds = new T.Points(
    seedGeometry,
    new T.PointsMaterial({
      size: 0.032,
      color: 0xfff6bd,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    }),
  );
  seeds.frustumCulled = false;
  scene.add(seeds);
  return (time) => {
    for (let i = 0; i < motes.length; i++) {
      const [x, y, z] = motes[i];
      centers.setXYZ(i, x + Math.sin(time * 0.39 + i) * 1.3, y + Math.cos(time * 0.7 + i) * 0.35, -z);
    }
    centers.needsUpdate = true;
    wind.value = time;
  };
}

// Split once by the centre of each object, keeping all parts of a tree together.
// Three.js frustum culls individual batches. Inactive cells cost no draw calls.
export function courseForest(forest, sightline) {
  const root = new T.Group(), cells = new Map();
  const dummy = new T.Object3D();
  forestMeshes(forest, (geo, material, items, place, shadow = true) => {
    material.clippingPlanes = [sightline];
    const buckets = new Map();
    items.forEach((item,i) => {
      dummy.rotation.set(0,0,0);
      dummy.scale.setScalar(1);
      const color = place(item,dummy,i);
      dummy.updateMatrix();
      const key = Math.floor(dummy.position.x / 48) + 100 * Math.floor(dummy.position.z / 48);
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push([dummy.matrix.clone(),color]);
    });
    for (const [key,entries] of buckets) {
      if (!cells.has(key)) {
        const node = new T.Group();
        cells.set(key,node);
        root.add(node);
      }
      const mesh = new T.InstancedMesh(geo,material,entries.length);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      entries.forEach(([matrix,color],i) => {
        mesh.setMatrixAt(i,matrix);
        if (color) mesh.setColorAt(i,color);
      });
      cells.get(key).add(mesh);
    }
  }, paint, randomStream(4417), noise);
  return {
    root,
    focus(h) {
      const { angle } = h.frame;
      const offset = h.frame.local(0,0);
      root.rotation.y = angle;
      root.position.set(offset.x,-h.originHeight,-offset.z);
      for (const [key,cell] of cells) {
        cell.visible = h.treeCells.has(key);
      }
    },
  };
}
