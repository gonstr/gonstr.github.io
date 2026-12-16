import * as T from 'three';

// All the distant figures and footballs share one draw call. Coordinates in
// each play area are metres along and across the mapped pitch or courtyard.
export function schoolyard(scene, h) {
  const { fields, yards } = h.district;
  if (!fields.length && !yards.length) return;
  const count = fields.length * 8 + yards.length * 5;
  const batch = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial(),
    count * 17 + fields.length,
  );
  batch.name = 'Erikslund playtime';
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
  batch.castShadow = batch.receiveShadow = true;
  batch.frustumCulled = false;
  scene.add(batch);
  const model = new T.Object3D(),
    part = new T.Object3D(),
    color = new T.Color();
  const shirts = [0xff5e37, 0x38a6ff, 0xffbf20, 0xe64782, 0x22c9a4];
  const skin = [0x995a3b, 0xffc28e, 0xc78958, 0xf7b885];
  const hair = [0x271c19, 0xeeb058, 0x512e23];
  let index = 0,
    initial = true;
  function oval(tint, x, y, z, w, a, d, tilt = 0) {
    part.position.set(x, y, z);
    part.rotation.x = tilt;
    part.scale.set(w, a, d);
    part.updateMatrix();
    part.matrix.premultiply(model.matrix);
    batch.setMatrixAt(index, part.matrix);
    if (initial) batch.setColorAt(index, color.set(tint));
    index++;
  }
  function place(area, u, v, angle, scale) {
    const c = Math.cos(area.yaw),
      s = Math.sin(area.yaw);
    const x = area.x + c * u - s * v,
      z = area.z + s * u + c * v;
    model.position.set(x, area.kind === 'pitch' ? area.y + 0.03 : h.height(x, z), -z);
    model.rotation.y = area.yaw + angle;
    model.scale.setScalar(scale);
    model.updateMatrix();
  }
  function child(area, u, v, angle, id, shirt, stride, run, kick = 0) {
    place(area, u, v, angle, 0.94 + 0.04 * (id % 4));
    const face = skin[id % 4],
      pants = 0x24314b;
    const hip = 0.62 + run * 0.045 * Math.sin(stride) ** 2;
    oval(shirt, 0, hip + 0.21, -0.025, 0.19, 0.26, 0.126, 0.12);
    oval(pants, 0, hip, 0, 0.16, 0.115, 0.115);
    oval(face, 0, hip + 0.55, -0.06, 0.133, 0.159, 0.139);
    oval(hair[id % 3], 0, hip + 0.62, -0.032, 0.143, 0.116, 0.146);
    oval(hair[id % 3], 0, hip + 0.555, 0.04, 0.135, 0.119, 0.088);
    for (const side of [-1, 1]) {
      const swing = side * run * Math.sin(stride);
      const leg = 0.65 * swing + (side === 1 ? kick * 1.16 : 0);
      const knee = leg - 0.13 - Math.max(0, -swing) * 0.8;
      const y = hip - 0.28 * Math.cos(leg),
        z = -0.28 * Math.sin(leg);
      oval(pants, 0.083 * side, (hip + y) / 2, z / 2, 0.075, 0.185, 0.077, leg);
      oval(
        pants,
        0.083 * side,
        y - 0.14 * Math.cos(knee),
        z - 0.14 * Math.sin(knee),
        0.056,
        0.17,
        0.06,
        knee,
      );
      oval(
        0xfff6da,
        0.083 * side,
        y - 0.28 * Math.cos(knee),
        z - 0.28 * Math.sin(knee) - 0.043,
        0.065,
        0.056,
        0.115,
      );
      const arm = -0.68 * swing,
        forearm = arm + 0.4 + 0.75 * run;
      const elbowY = hip + 0.32 - 0.21 * Math.cos(arm),
        elbowZ = -0.035 - 0.21 * Math.sin(arm);
      oval(shirt, 0.185 * side, (hip + 0.32 + elbowY) / 2, (elbowZ - 0.035) / 2, 0.066, 0.14, 0.069, arm);
      oval(
        shirt,
        0.19 * side,
        elbowY - 0.1 * Math.cos(forearm),
        elbowZ - 0.1 * Math.sin(forearm),
        0.054,
        0.13,
        0.056,
        forearm,
      );
      oval(
        face,
        0.19 * side,
        elbowY - 0.22 * Math.cos(forearm),
        elbowZ - 0.22 * Math.sin(forearm),
        0.047,
        0.066,
        0.049,
      );
    }
  }
  function football(field, time) {
    // A small passing game at the edge nearest the woods, with runners moving
    // into space. Sample the receiver's position at the end of each pass.
    const large = field.width > 90;
    const x = large ? -26 : 13,
      z = large ? -16 : 9;
    const point = (i, t) => {
      const a = (Math.PI * i) / 4 + 0.13 * t;
      return [x + 11 * Math.cos(a), z + 6 * Math.sin(a)];
    };
    const pass = 1.65,
      step = Math.floor(time / pass),
      f = time / pass - step;
    const sender = (step * 3) % 8,
      receiver = (sender + 3) % 8;
    const [ax, az] = point(sender, step * pass),
      [bx, bz] = point(receiver, (step + 1) * pass);
    const u = T.MathUtils.lerp(ax, bx, 0.025 + 0.95 * f),
      v = T.MathUtils.lerp(az, bz, 0.025 + 0.95 * f);
    for (let i = 0; i < 8; i++) {
      const [px, pz] = point(i, time);
      const kick = i === sender ? 1 - T.MathUtils.smoothstep(f, 0, 0.2) : 0;
      child(field, px, pz, Math.atan2(px - u, v - pz), i, shirts[i % 2], time * 7 + i, 0.55, kick);
    }
    place(field, u, v, 0, 1);
    oval(0xffffff, 0, 0.12 + 0.53 * Math.abs(Math.sin(f * Math.PI * 2)) * (1 - f), 0, 0.12, 0.12, 0.12);
  }
  function animate(time) {
    index = 0;
    for (const field of fields) football(field, time);
    for (const yard of yards) {
      // A game of tag around the courtyard.
      for (let i = 0; i < 5; i++) {
        const a = time * 0.54 + i * 1.21 + 0.24 * Math.sin(i + time);
        const x = 6 * Math.cos(a),
          z = 3.7 * Math.sin(a);
        child(yard, x, z, Math.atan2(6 * Math.sin(a), 3.7 * Math.cos(a)), i, shirts[i], time * 10 + i, 1);
      }
    }
    batch.count = index;
    batch.instanceMatrix.needsUpdate = true;
    if (initial) batch.instanceColor.needsUpdate = true;
    initial = false;
  }
  animate(0);
  return animate;
}
