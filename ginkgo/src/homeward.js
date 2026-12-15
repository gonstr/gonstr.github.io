import * as T from 'three';

const V = (...args) => new T.Vector3(...args);
const smooth = (t, a, b) => T.MathUtils.smoothstep(t, a, b);
const up = V(0, 1, 0);

export function homeward(basket, group, add, box, floor) {
  // Follow the tree line on the right of the green. The seated poses, horse
  // and final camera share this frame, independent of the basket position.
  const yaw = -1.38;
  const offset = V(9.65, 0, -6.8);
  const fromSeat = (x, y, z) => V(x, y, z).applyAxisAngle(up, yaw).add(offset);
  const fill = new T.PointLight(0xffdfb1, 12, 7);
  fill.position.copy(fromSeat(0.32, 3, 2));
  basket.add(fill);
  const sphere = new T.SphereGeometry(1, 18, 12);
  const cone = new T.ConeGeometry(1, 1, 12);
  const ball = (p, c, ...args) => add(p, sphere, c, ...args);
  const bar = (p, c, ...args) => add(p, box, c, ...args);
  const point = (p, c, ...args) => add(p, cone, c, ...args);
  function stroke(parent, c, r, ...points) {
    const curve = new T.CatmullRomCurve3(points.map((a) => new T.Vector3(...a)));
    return add(parent, new T.TubeGeometry(curve, 12, r, 7), c, 0, 0, 0, 1, 1);
  }
  function limb(p, c, a, b, r, s = r) {
    const start = new T.Vector3(...a),
      end = new T.Vector3(...b);
    const center = start.clone().lerp(end, 0.5);
    const m = add(
      p,
      new T.CylinderGeometry(s, r, 1, 14),
      c,
      ...center.toArray(),
      1,
      start.distanceTo(end),
      1,
    );
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), end.sub(start).normalize());
    ball(p, c, ...a, r, r, r);
    ball(p, c, ...b, s, s, s);
  }
  const wood = 0x9c552c,
    frame = 0x32413c,
    navy = 0x272e42,
    hood = 0x54524b,
    jeans = 0x586071,
    white = 0xf2f1e9,
    skin = 0xefa77e,
    cap = 0xe4c9a8;
  const seat = group(basket, offset.x, floor(offset.x, offset.z), offset.z);
  seat.rotation.y = yaw;
  seat.name = 'bench';
  for (let i = 0; i < 4; i++) {
    bar(seat, i % 2 ? wood : 0xb36938, 0, 0.465, i * 0.133 - 0.19, 2.17, 0.055, 0.122);
    bar(
      seat,
      i % 2 ? wood : 0xb36938,
      0,
      0.62 + i * 0.136,
      -0.26 - i * 0.021,
      2.17,
      0.118,
      0.045,
    ).rotation.x = -0.15;
  }
  for (const x of [-0.84, 0.84]) {
    for (const z of [-0.19, 0.19]) bar(seat, frame, x, 0.22, z, 0.067, 0.45, 0.07);
    bar(seat, frame, x, 0.41, 0, 0.08, 0.065, 0.55);
    bar(seat, frame, x, 0.72, -0.302, 0.06, 0.7, 0.059).rotation.x = -0.15;
    for (let i = 0; i < 4; i++)
      ball(seat, frame, x, 0.62 + i * 0.136, -0.235 - i * 0.021, 0.012, 0.012, 0.006);
  }
  const man = group(seat, -0.265, 0.5, 0);
  ball(man, jeans, 0, 0.08, 0, 0.228, 0.13, 0.171);
  for (const side of [-1, 1]) {
    const x = side * 0.172;
    limb(man, jeans, [x * 0.67, 0.08, 0], [x, 0.044, 0.401], 0.112, 0.092);
    limb(man, jeans, [x, 0.044, 0.401], [x + 0.045, -0.401, 0.53 + side * 0.074], 0.085, 0.062);
    ball(man, white, x + 0.05, -0.42, 0.58 + side * 0.074, 0.084, 0.073, 0.17).rotation.y = side * 0.15;
    ball(man, 0xcacbc5, x + 0.05, -0.468, 0.58 + side * 0.074, 0.088, 0.03, 0.18);
  }
  const torso = group(man, 0, 0.13, 0);
  ball(torso, navy, 0, 0.256, 0, 0.247, 0.355, 0.169);
  ball(torso, navy, 0, 0.41, 0, 0.272, 0.176, 0.159);
  ball(torso, hood, 0, 0.552, -0.031, 0.232, 0.096, 0.183);
  ball(torso, skin, 0, 0.575, 0.01, 0.083, 0.11, 0.08);
  stroke(torso, hood, 0.006, [0, 0.04, 0.119], [0, 0.29, 0.171], [0, 0.544, 0.12]);
  const face = group(torso, 0, 0.736, 0.044);
  ball(face, skin, 0, 0, 0, 0.136, 0.172, 0.134);
  ball(face, skin, 0, -0.063, 0.03, 0.117, 0.109, 0.117);
  ball(face, 0x82604a, 0, 0.017, -0.055, 0.142, 0.138, 0.107);
  ball(face, skin, 0, -0.048, 0.143, 0.021, 0.028, 0.022);
  stroke(face, 0x984d40, 0.004, [-0.032, -0.09, 0.134], [0, -0.098, 0.138], [0.032, -0.09, 0.134]);
  for (const side of [-1, 1]) {
    ball(face, skin, side * 0.134, -0.028, 0, 0.027, 0.039, 0.021);
    ball(face, 0x302631, side * 0.055, -0.016, 0.13, 0.011, 0.017, 0.008);
    ball(face, 0x76533e, side * 0.055, 0.015, 0.124, 0.028, 0.006, 0.008).rotation.z = side * 0.13;
    if (side === 1) continue;
    limb(torso, navy, [side * 0.214, 0.4, 0], [side * 0.298, 0.088, 0.115], 0.094, 0.076);
    limb(torso, navy, [side * 0.298, 0.088, 0.115], [side * 0.176, 0.106, 0.327], 0.076, 0.059);
    ball(torso, skin, side * 0.148, 0.1, 0.345, 0.056, 0.049, 0.071);
  }
  // Animated sleeve sections pivot at shoulder and elbow.
  const shoulder = V(0.214, 0.4, 0);
  const elbow = ball(torso, navy, 0.298, 0.088, 0.115, 0.076, 0.076, 0.076);
  const palm = ball(torso, skin, 0.148, 0.1, 0.345, 0.056, 0.054, 0.068);
  const sleeve = add(torso, new T.CylinderGeometry(0.076, 0.094, 1, 16), navy, 0, 0, 0, 1, 1);
  const cuff = add(torso, new T.CylinderGeometry(0.057, 0.076, 1, 16), navy, 0, 0, 0, 1, 1);
  function span(mesh, a, b) {
    const axis = b.clone().sub(a);
    mesh.position.lerpVectors(a, b, 0.5);
    mesh.scale.y = axis.length();
    mesh.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  ball(face, cap, 0, 0.08, -0.005, 0.154, 0.137, 0.163);
  ball(face, cap, 0, 0.052, 0.148, 0.158, 0.017, 0.132).rotation.x = 0.13;
  ball(face, 0xb49279, 0, 0.216, -0.005, 0.016, 0.009, 0.016);
  // The cat lies across both forearms, paws dangling over the sleeve.
  const black = 0x171624;
  const cat = group(torso, 0, 0.175, 0.287);
  cat.scale.setScalar(1.12);
  ball(cat, black, -0.036, 0, 0, 0.235, 0.105, 0.107);
  const tail = stroke(
    cat,
    black,
    0.023,
    [-0.21, 0, 0],
    [-0.28, -0.032, 0.083],
    [-0.292, -0.222, 0.16],
    [-0.36, -0.265, 0.18],
  );
  const paws = group(cat, 0.145, 0.021, 0.035);
  const kitten = group(cat, 0.15, 0.078, 0.026);
  ball(kitten, black, 0, 0, 0, 0.103, 0.094, 0.096);
  // Each hind leg folds forward at the stifle and back at the hock.
  // Keep the paws slightly staggered so both read in the front view.
  const hindLegs = [-1, 1].map((side) => {
    const hip = group(cat, -0.178 + side * 0.012, 0.003, side * 0.062);
    hip.name = 'hindHip' + side;
    ball(hip, black, 0, -0.028, 0, 0.062, 0.085, 0.052);
    const knee = group(hip, 0, -0.093, 0);
    limb(knee, black, [0, 0, 0], [0, -0.094, 0], 0.036, 0.023);
    const hock = group(knee, 0, -0.094, 0);
    limb(hock, black, [0, 0, 0], [0, -0.065, 0], 0.023, 0.02);
    const paw = group(hock, 0, -0.065, 0);
    paw.name = 'hindPaw' + side;
    ball(paw, black, 0.012, 0, 0, 0.036, 0.022, 0.024);
    return { hip, knee, hock, paw, side };
  });
  const eyes = [];
  for (const side of [-1, 1]) {
    point(kitten, black, side * 0.064, 0.079, 0, 0.045, 0.11, 0.038).rotation.z = -side * 0.26;
    point(kitten, 0x703d50, side * 0.066, 0.088, 0.021, 0.024, 0.064, 0.017).rotation.z = -side * 0.26;
    const eye = group(kitten, side * 0.043, 0.005, 0.087);
    eyes.push(eye);
    ball(eye, 0xffce43, 0, 0, 0, 0.021, 0.014, 0.009);
    ball(eye, 0x15141f, 0, 0, 0.008, 0.005, 0.013, 0.003);
    ball(eye, white, 0.005, 0.005, 0.01, 0.003, 0.003, 0.002);
    limb(paws, black, [side * 0.03, 0, 0], [0.017 + side * 0.041, -0.156, 0.071], 0.032, 0.024);
  }
  ball(kitten, 0xa7807a, 0, -0.023, 0.095, 0.01, 0.006, 0.005);

  // A flaxen mane, white socks and a blaze on a dark chestnut coat.
  const meadow = fromSeat(-4.45, 0, -5.5);
  const horse = group(basket, meadow.x, floor(meadow.x, meadow.z), meadow.z);
  horse.rotation.y = yaw - 0.16;
  horse.scale.x = -1;
  horse.name = 'horse';
  const coat = 0x674234,
    shade = 0x452e2b,
    mane = 0xe3d3b4;
  ball(horse, coat, 0, 1.157, 0, 0.84, 0.405, 0.355);
  ball(horse, coat, 0.52, 1.202, 0, 0.42, 0.45, 0.38);
  ball(horse, coat, -0.5, 1.203, 0, 0.374, 0.447, 0.341);
  for (const side of [-1, 1]) {
    for (const rear of [false, true]) {
      const x = rear ? 0.56 : -0.54,
        z = side * 0.202;
      const foot = x + side * 0.095,
        joint = x + (rear ? 0.157 : -0.044);
      limb(horse, coat, [x, 1.197, z], [x - (rear ? 0.115 : 0), 0.84, z], rear ? 0.222 : 0.172, 0.119);
      limb(horse, shade, [x - (rear ? 0.115 : 0), 0.84, z], [joint, 0.525, z], 0.122, 0.08);
      limb(horse, shade, [joint, 0.525, z], [foot, 0.23, z], 0.075, 0.058);
      // Place each hoof on its own patch of the hillside.
      const hoof = V(0.04 - foot, 0, z)
        .applyAxisAngle(up, horse.rotation.y)
        .add(horse.position);
      const rise = floor(hoof.x, hoof.z) - horse.position.y;
      limb(horse, mane, [foot, 0.23, z], [foot - 0.018, 0.118 + rise, z], 0.061, 0.075);
      add(
        horse,
        new T.CylinderGeometry(0.077, 0.096, 1, 16),
        0x34292a,
        foot - 0.04,
        0.06 + rise,
        z,
        1,
        0.12,
        1,
      );
    }
  }
  const swish = group(horse, 0.84, 1.404, 0);
  for (let i = -2; i <= 2; i++)
    stroke(
      swish,
      i % 2 ? mane : 0xbba687,
      0.039,
      [0, 0, i * 0.03],
      [0.18, -0.23, i * 0.045],
      [0.211, -0.68, i * 0.038],
      [0.27, -1.17 + i * 0.024, i * 0.047],
    );
  const neck = group(horse, -0.48, 1.315, 0);
  limb(neck, coat, [0, 0, 0], [-0.752, -0.538, 0], 0.319, 0.192);
  for (let i = 0; i < 23; i++) {
    const t = i / 23;
    stroke(
      neck,
      i % 3 ? mane : 0xbcab91,
      0.03,
      [-0.06 - 0.78 * t, 0.35 - 0.66 * t, 0.024],
      [-0.124 - 0.78 * t, 0.27 - 0.63 * t, 0.255 - 0.052 * t],
      [-0.19 - 0.73 * t, -0.14 - 0.59 * t + Math.sin(i * 1.47) * 0.064, 0.32 - 0.092 * t],
    );
  }
  const head = group(neck, -0.79, -0.562, 0);
  head.rotation.y = 0.32;
  limb(head, coat, [0, 0, 0], [-0.21, -0.496, 0], 0.21, 0.126);
  ball(head, shade, -0.222, -0.536, 0, 0.149, 0.128, 0.154);
  stroke(head, white, 0.031, [-0.198, 0.064, 0], [-0.268, -0.223, 0], [-0.346, -0.484, 0]);
  for (const side of [-1, 1]) {
    point(head, shade, -0.025, 0.203, side * 0.11, 0.062, 0.214, 0.052).rotation.z = 0.25;
    ball(head, 0x1c181d, -0.135, -0.082, side * 0.164, 0.036, 0.03, 0.016);
    ball(head, white, -0.149, -0.075, side * 0.178, 0.008, 0.008, 0.004);
    ball(head, 0x23191a, -0.29, -0.562, side * 0.128, 0.033, 0.019, 0.009);
  }
  function idle(t, after = -10) {
    const jump = T.MathUtils.clamp((after - 1.85) / 0.52, 0, 1);
    const arc = 4 * jump * (1 - jump);
    const crouch = smooth(after, 1.5, 1.84) - smooth(after, 1.84, 1.97);
    const land = smooth(after, 2.32, 2.43) - smooth(after, 2.43, 2.72);
    const hug = smooth(after, 2.45, 3.95);
    cat.position.set(
      0.519 * jump,
      0.175 + 0.334 * arc - 0.047 * crouch - 0.032 * land + 0.029 * jump,
      0.287 + 0.106 * arc + 0.016 * jump,
    );
    cat.rotation.z = 0.38 * Math.sin(2 * Math.PI * jump);
    cat.scale.set(1.12 + 0.12 * arc, 1.12 - 0.23 * (crouch + land), 1.12);
    for (const { hip, knee, hock, paw, side } of hindLegs) {
      const phase = after + side * 0.018;
      const push = smooth(phase, 1.84, 2.01) - smooth(phase, 2.04, 2.27);
      const tuck = crouch + land;
      const catchLap = smooth(phase, 2.09, 2.3) - smooth(phase, 2.34, 2.52);
      hip.rotation.z = 0.86 + side * 0.16 + 0.41 * tuck - 1.35 * push + 0.23 * catchLap;
      knee.rotation.z = -1.92 - 0.52 * tuck + 1.19 * push + 0.43 * catchLap;
      hock.rotation.z = 1.26 + 0.36 * tuck - 0.86 * push - 0.35 * catchLap;
      paw.rotation.z = -hip.rotation.z - knee.rotation.z - hock.rotation.z - 0.56 * push;
    }
    paws.rotation.z = arc * 0.96;
    tail.rotation.z = -0.68 * arc + 0.065 * Math.sin(t * 2);
    const reach = smooth(after, 2.49, 3.36);
    const settle = smooth(after, 3.36, 3.95);
    elbow.position.set(0.298, 0.088, 0.115).lerp(V(0.435, 0.522, -0.142), reach);
    elbow.position.y += 0.084 * Math.sin(Math.PI * reach);
    palm.position
      .set(0.148, 0.1, 0.345)
      .lerp(V(0.595, 0.62, -0.285), reach)
      .lerp(V(0.73, 0.47, 0.205), settle);
    palm.position.x -= 0.114 * Math.sin(Math.PI * reach);
    palm.position.z -= 0.12 * Math.sin(Math.PI * reach);
    palm.position.y += 0.038 * Math.sin(Math.PI * settle);
    palm.position.x += 0.142 * Math.sin(Math.PI * settle);
    span(sleeve, shoulder, elbow.position);
    span(cuff, elbow.position, palm.position.clone().lerp(elbow.position, 0.075));
    torso.rotation.z = -0.055 * hug;
    torso.rotation.x = 0.034 + 0.015 * Math.sin(1.7 * t);
    face.rotation.set(0.236 + 0.08 * Math.sin(t * 0.65), 0.32 + 0.18 * Math.sin(t * 0.45), -0.06);
    face.rotation.y += 0.26 * hug;
    kitten.rotation.y = 0.33 * Math.sin(t * 0.83);
    eyes.forEach((eye) => (eye.scale.y = 0.08 + 0.92 * Math.min(1, Math.abs(Math.sin(t * 0.74)) * 14)));
    neck.rotation.z = 0.06 + 0.043 * Math.sin(t * 1.85);
    swish.rotation.x = 0.17 * Math.sin(t * 1.54);
  }

  function sequence(pose) {
    // The fade hides the cut to the same short walk beside the bench on every finish.
    const start = V(2.65, 0, 0.85);
    const end = V(0.27, 0, 0.59);
    const length = start.distanceTo(end);
    const heading = Math.atan2(start.x - end.x, start.z - end.z);
    // Ease over the first and last part of a step while retaining a
    // constant speed in between, so the walking cycle tracks ground distance.
    const ramp = 0.32;
    const duration = length / 1.3 + ramp;
    return (time, t, camera, target) => {
      const after = time - duration;
      const elapsed = T.MathUtils.clamp(time, 0, duration);
      const travel =
        (elapsed -
          ramp / 2 +
          Math.max(0, ramp - elapsed) ** 2 / (2 * ramp) -
          Math.max(0, elapsed - duration + ramp) ** 2 / (2 * ramp)) /
        (duration - ramp);
      const sit = smooth(after, 0.55, 1.42);
      const turn = smooth(after, -0.24, 0.67);
      const distance = travel * length;
      const gait = smooth(time, 0, 0.23) * (1 - smooth(after, -0.38, 0.03));
      const point = start.clone().lerp(end, travel);
      const facing = T.MathUtils.lerp(heading, Math.PI, turn);
      point.z -= 0.52 * sit;
      point.applyAxisAngle(up, yaw).add(offset);
      point.y = T.MathUtils.lerp(floor(point.x, point.z), seat.position.y, sit);
      pose.walk(
        point.clone().add(basket.position),
        yaw + facing,
        (distance * Math.PI) / 0.545,
        gait,
        sit,
        smooth(after, 3.48, 4.4),
        t,
      );
      idle(t, after);

      const framing = Math.max(3.85, 6.2 / camera.aspect);
      camera.position.copy(fromSeat(-0.15, seat.position.y + 1.16, framing)).add(basket.position);
      target.copy(fromSeat(-0.12, seat.position.y + 0.73, 0)).add(basket.position);
      return after >= 5;
    };
  }
  return { idle, sequence };
}
