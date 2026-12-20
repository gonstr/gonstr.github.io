import * as T from 'three';

function pitchLines(ctx, w, height) {
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 ? '#488254' : '#508c59';
    ctx.fillRect((i * w) / 16, 0, w / 16, height);
  }
  ctx.strokeStyle = '#f6f8dd';
  ctx.lineWidth = 3;
  ctx.strokeRect(56, 48, w - 112, height - 96);
  ctx.beginPath();
  ctx.arc(w / 2, height / 2, 81, 0, 2 * Math.PI);
  ctx.moveTo(w / 2, 48);
  ctx.lineTo(w / 2, height - 48);
  ctx.stroke();
  for (const sign of [-1, 1]) {
    const edge = sign === 1 ? 56 : w - 56;
    ctx.strokeRect(edge, height / 2 - 165, sign * 145, 330);
    ctx.strokeRect(edge, height / 2 - 78, sign * 50, 156);
    ctx.fillStyle = '#fff';
    ctx.fillRect(edge + sign * 98 - 3, height / 2 - 3, 6, 6);
  }
}

// Place scenery in the same local frame as the collision boxes. Batch small
// details across the entire neighbourhood, including window trim and lamps.
export function districtScene(scene, h, instances, paint) {
  const boxes = [];
  const white = 0xf5f1de,
    steel = 0x505d60,
    glass = 0x395461;
  function parts({ x, y, z, yaw }) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    return (u, v, t, w, height, d, color, tilt = 0) => {
      boxes.push([x + c * u - s * t, y + v, -z - s * u - c * t, yaw, w, height, d, color, tilt]);
    };
  }
  const trees = h.district.backdrop;
  if (trees.length) {
    instances(
      new T.IcosahedronGeometry(1, 1),
      new T.MeshLambertMaterial(),
      trees,
      ({ x, z, y, height }, m) => {
        m.position.set(x, y + height * 0.64, -z);
        m.scale.set(3.6, height * 0.44, 3.6);
        return new T.Color(0x44713c).multiplyScalar(height / 14);
      },
      false,
    );
    // Keep trunks in their own batch so the editor can associate each
    // trunk and crown with the same owner, independently of the buildings.
    instances(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial({ color: 0x544332 }),
      trees,
      ({ x, y, z, height, radius = 0.21 }, m) => {
        m.position.set(x, y + height * 0.2, -z);
        m.scale.set(radius * 2, height * 0.5, radius * 2);
      },
    );
  }
  if (h.district.parking) {
    const lot = h.district.parking;
    const cs = Math.cos(lot.yaw),
      sn = Math.sin(lot.yaw);
    const pavement = parts({ ...lot, y: h.height(lot.x, lot.z) });
    pavement(0, -0.12, 0, 57, 0.26, 60, 0x75797a);
    for (let i = -8; i <= 8; i++) {
      for (const v of [-21, -10, 7, 20]) {
        pavement(i * 3, 0.03, v, 0.08, 0.02, 5, white);
        if (i === 8 || (i * 7 + v) % 3 === 0) continue;
        const u = i * 3 + 1.5;
        const car = parts({
          x: lot.x + cs * u - sn * v,
          z: lot.z + sn * u + cs * v,
          y: h.height(lot.x, lot.z),
          yaw: lot.yaw,
        });
        const paint = [0xe5e4dd, 0x394657, 0xa74135, 0x547b86, 0x777a7f][Math.abs(i + v) % 5];
        car(0, 0.66, 0, 1.85, 0.78, 4.45, paint);
        car(0, 1.24, 0, 1.66, 0.56, 2.6, glass);
        car(0, 1.54, 0, 1.68, 0.11, 2.6, paint);
        for (const side of [-1, 1]) {
          for (const end of [-1, 1]) car(side * 0.86, 0.36, end * 1.44, 0.26, 0.65, 0.72, 0x202423);
          car(side * 0.61, 0.74, 2.24, 0.5, 0.21, 0.04, white);
          car(side * 0.61, 0.74, -2.24, 0.5, 0.21, 0.04, 0xbb2924);
        }
      }
    }
  }
  for (const lamp of h.district.lamps) {
    const box = parts(lamp);
    box(0, 2.35, 0, 0.11, 5.3, 0.11, steel);
    box(0, 5, -0.37, 0.13, 0.12, 0.86, steel);
    box(0, 4.96, -0.86, 0.38, 0.16, 0.55, white);
  }
  for (const lot of h.district.lots) {
    const { x, y, z, width: w, depth: d, kind, height: a, yaw } = lot;
    const box = parts(lot);
    if (kind === 'pitch') {
      const turf = new T.Mesh(
        new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
        new T.MeshLambertMaterial({ map: paint(1024, 576, pitchLines) }),
      );
      turf.position.set(x, y + 0.024, -z);
      turf.rotation.y = yaw;
      turf.receiveShadow = true;
      scene.add(turf);
      for (const side of [-1, 1]) {
        const line = side * w * (0.5 - 56 / 1024);
        box(line, 2.45, 0, 0.13, 0.13, 7.45, white);
        for (const end of [-1, 1]) {
          box(line, 1.22, end * 3.66, 0.13, 2.44, 0.13, white);
          box(line + side * 0.9, 0.08, end * 3.66, 1.8, 0.12, 0.12, white);
          box(line + side * 1.8, 1, end * 3.66, 0.08, 2, 0.08, white);
        }
        for (let i = -1; i <= 1; i++) {
          const u = w * 0.39 * i,
            t = side * (d / 2 + 0.65);
          box(u, 7, t, 0.24, 14, 0.24, steel);
          box(u, 14, t, 2.3, 1.25, 0.33, steel);
          for (let k = -1; k <= 1; k++) box(u + k * 0.72, 14, t - side * 0.2, 0.62, 0.96, 0.12, white);
        }
        for (let i = -12; i <= 12; i++) box(line + side * 1.8, 1, i * 0.3, 0.025, 2, 0.024, 0xb6c8b8);
        for (let i = 1; i <= 7; i++) box(line + side * 1.8, i * 0.28, 0, 0.025, 0.024, 7.3, 0xb6c8b8);
        // Ball stop fence behind each goal.
        for (let i = -4; i <= 4; i++) box((side * w) / 2, 2.5, i * d * 0.11, 0.1, 5, 0.1, steel);
        for (let i = 1; i <= 3; i++) box((side * w) / 2, i * 1.65, 0, 0.06, 0.06, d * 0.88, steel);
      }
      continue;
    }
    const house = kind === 'house',
      school = kind === 'school';
    const wall = house ? [0xb0543f, 0xe6ba77, 0xdad5bc, 0x934036][lot.variant] : school ? 0x9d4937 : 0xbfc3b8;
    box(0, a / 2 - 1, 0, w, a + 2, d, wall);
    box(0, 0, 0, w + 0.14, 1.1, d + 0.14, 0x81847d);
    if (house) {
      for (const side of [-1, 1])
        box(
          0,
          a + 0.64,
          side * d * 0.25,
          w + 0.7,
          0.28,
          Math.hypot(d / 2, 1.5) + 0.6,
          0x643e35,
          -side * Math.atan2(1.5, d / 2),
        );
      // Stepped infill sits under the sloped roof panels.
      for (let i = 1; i <= 10; i++) box(0, a + 0.15 * i - 0.08, 0, w, 0.16, d * (1 - i / 11), wall);
      for (const side of [-1, 1]) {
        for (const level of [1.7, 4.1]) {
          box((side * w) / 2, level, 0, 0.13, 1.6, 1.62, white);
          box((side * w) / 2, level, 0, 0.16, 1.4, 1.42, glass);
        }
      }
      box(w * 0.27, a + 1.35, 0, 0.7, 1.7, 0.75, steel);
    } else {
      box(0, a, 0, w + 0.75, 0.55, d + 0.75, steel);
      box(0, a + 0.55, 0, w * 0.3, 0.85, d * 0.18, 0x878d8d);
    }
    for (const side of [-1, 1]) {
      const front = (side * d) / 2;
      const count = Math.max(2, Math.floor(w / 3));
      for (let i = 0; i < count; i++) {
        const u = ((i + 0.5) / count - 0.5) * w;
        box(u, a * 0.72, front, 2, 1.64, 0.12, white);
        box(u, a * 0.72, front, 1.8, 1.43, 0.15, glass);
        if (!house) box(u, a * 0.45, front, 0.11, a * 0.9, 0.19, steel);
        if (i !== Math.floor(count / 2)) box(u, 1.65, front, 1.69, 1.33, 0.16, glass);
      }
      box(0, 1.22, front, house ? 1.1 : 3.3, 2.44, 0.3, glass);
      box(0, 2.64, front + side * 0.46, house ? 1.7 : 5, 0.2, 1.35, steel);
      if (!house) {
        box((side * w) / 2, a * 0.73, 0, 0.14, 1.6, d * 0.9, glass);
        for (let i = -4; i <= 4; i++) box((side * w) / 2, a * 0.5, i * d * 0.11, 0.2, a, 0.15, steel);
      }
    }
    if (!house) {
      const sign = paint(768, 96, (ctx) => {
        ctx.fillStyle = '#214963';
        ctx.fillRect(0, 0, 768, 96);
        ctx.fillStyle = 'white';
        ctx.textAlign = 'center';
        ctx.font = 'bold 64px sans-serif';
        ctx.fillText(school ? 'Brinkskolan' : kind, 384, 71, 730);
      });
      const panel = new T.Mesh(new T.PlaneGeometry(12, 1.5), new T.MeshLambertMaterial({ map: sign }));
      panel.position.set(x + Math.sin(yaw) * (d / 2 + 0.2), y + 4.4, -z + Math.cos(yaw) * (d / 2 + 0.2));
      panel.rotation.y = yaw;
      scene.add(panel);
    }
  }
  if (boxes.length)
    instances(
      new T.BoxGeometry(),
      new T.MeshLambertMaterial(),
      boxes,
      ([x, y, z, yaw, w, a, d, tint, tilt], m) => {
        m.position.set(x, y, z);
        m.rotation.set(tilt, yaw, 0, 'YXZ');
        m.scale.set(w, a, d);
        return new T.Color(tint);
      },
    );
}
