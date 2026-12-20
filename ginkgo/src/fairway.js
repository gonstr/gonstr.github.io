import { followPutt, puttView } from './puttCamera';
import { trailLog } from './pairMoments';
import { together as storyPair } from './together';
import { schoolyard } from './schoolyard';
import { practice as storyPractice } from './practice';
import * as T from 'three';
import { createPhysics } from './physics';
import { bag, ground, launch, stanceHeight } from './course';
import { spinDirection } from './flightPath';

import { homeward as storyEnding } from './homeward';
import { landscape, courseForest } from './landscape';
import { createGolfer, RELEASE } from './golfer';
const pi = Math.PI;
const vec = (x, y, z) => new T.Vector3(x, y, z);
const position = (p) => vec(p.x, p.y, -p.z);
const ease = (t) => t * t * (3 - 2 * t);

function aimMarkerTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.translate(128, 32);
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const side of [-1, 1]) {
    ctx.moveTo(side * 54, 0);
    ctx.lineTo(side * 98, 0);
  }
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#fffce1';
  ctx.stroke();
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

export function disposeGroup(root) {
  root.traverse(m => {
    m.skeleton?.dispose();
    m.geometry?.dispose();
    m.material?.map?.dispose();
    m.material?.dispose();
    if (m.isInstancedMesh) m.dispose();
  });
  root.clear();
}

export function disposeCourse(course) {
  if (course.forest) disposeGroup(course.forest.root);
  if (course.renderer) {
    course.renderer.dispose();
    course.renderer.forceContextLoss();
    course.renderer.domElement.remove();
  }
  course.renderer = course.forest = course.scene = null;
}

export function createFairway(host, { pin, angles, course }, hole, finish, onSettled, players, model) {
  if (!onSettled || players) return renderFairway(host, pin, hole, finish, { players, model, angles, course });
  return renderFairway(host, pin, hole, finish, {
    onSettled,
    angles,
    course,
    together: storyPair,
    practice: storyPractice,
    homeward: storyEnding,
  });
}

// Gameplay and the local editor share lighting, terrain, and course furniture.
export function buildScenery(scene, camera, renderer, hole, course, physics, homeward, track) {
  scene.fog = new T.FogExp2([0x9bc4df, 0xe8d8b9, 0x9ebfdb][hole.theme], hole.height ? 0.009 : 0.00355);
  // Tie golden hour to the hole so restarts and story scenes keep the same light.
  const dusk = { 14: 0.12, 15: 0.3, 16: 0.52, 17: 0.76, 18: 1 }[hole.n] ?? 0;
  const sun = vec(hole.theme === 1 ? -48 : 48, hole.theme === 2 ? 41 : 54, -22).normalize();
  if (dusk) {
    const [[x, z], [x1, z1]] = hole.district.exitPath;
    sun
      .set(x1 - x, 0, z - z1)
      .normalize()
      .setY(T.MathUtils.lerp(0.76, 0.14, dusk))
      .normalize();
    scene.fog.color.lerp(new T.Color(0xf1a477), dusk);
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(820, 32, 24),
    new T.ShaderMaterial({
      uniforms: {
        dusk: { value: dusk },
        horizon: { value: dusk ? sun : vec(0.76, 0.75, -0.62).normalize() },
      },
      side: T.BackSide,
      vertexShader:
        'varying vec3 dir; void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 dir;
      uniform float dusk;
      uniform vec3 horizon;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float cloud(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(dir);
        vec3 c=mix(vec3(.68,.94,1.),vec3(.043,.38,.72),smoothstep(-.09,.59,d.y));
        vec2 p=d.xz/max(d.y,.02)*1.8;
        float haze=cloud(p)*.53+cloud(p*2.21)*.26+cloud(p*4.42)*.14+cloud(p*9.)*.07;
        float sun=max(0.,dot(d,horizon));
        c=mix(c,vec3(1.,1.,.97),smoothstep(.49,.78,haze)*smoothstep(.02,.24,d.y));
        c+=vec3(1.,.84,.59)*(pow(sun,12.)*.36+pow(sun,350.)+pow(sun,4200.)*4.);
        vec3 evening=mix(vec3(1.,.37,.14),vec3(.21,.13,.35),smoothstep(.02,.46,d.y));
        evening+=vec3(1.,.58,.23)*(pow(sun,50.)*.64+smoothstep(.9993,.9996,sun)*3.);
        c=mix(c,evening,dusk);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
  // Carry the sunset into the shaded corridor on 18, even under dense crowns.
  const ambient = new T.HemisphereLight(0xdcefff, 0xe3c596, 1.66);
  ambient.color.lerp(new T.Color(0xffc2b1), dusk);
  ambient.groundColor.lerp(new T.Color(0xe59d82), dusk);
  scene.add(sky, ambient);
  const light = new T.DirectionalLight([0xffe6ba, 0xffda9b, 0xfff1d1][hole.theme], 3.28);
  light.color.lerp(new T.Color(0xff9854), dusk);
  light.intensity = T.MathUtils.lerp(3.28, 2.45, dusk);
  const shadow = light.shadow;
  light.castShadow = true;
  Object.assign(shadow.camera, { left: -120, right: 120, bottom: -90, top: 90, near: 1, far: 360 });
  shadow.camera.updateProjectionMatrix();
  const resolution = Math.min(renderer.capabilities.maxTextureSize, track ? 2048 : 4096);
  shadow.mapSize.set(resolution, resolution * 0.75);
  shadow.bias = -0.00012;
  shadow.normalBias = 0.045;
  scene.add(light, light.target);

  // Align the sun's orthographic grid to whole texels so shadows don't shimmer
  // as the chase camera moves. Keep the sun direction constant throughout.
  const texel = 240 / resolution;
  const shadowRight = vec(0, 1, 0).cross(sun).normalize();
  const shadowUp = sun.clone().cross(shadowRight);
  function updateSun(target) {
    const focus = light.target.position;
    // Look down the fairway, with space behind the camera for nearby casters.
    focus.subVectors(target, camera.position).setY(0).setLength(68).add(camera.position);
    focus.y = ground(hole, focus.x, -focus.z);
    for (const axis of [shadowRight, shadowUp]) {
      const offset = focus.dot(axis);
      focus.addScaledVector(axis, Math.round(offset / texel) * texel - offset);
    }
    light.position.copy(focus).addScaledVector(sun, 180);
  }

  const box = new T.BoxGeometry();
  const tube = new T.CylinderGeometry(1, 1, 1, 24);

  const materials = new Map();
  function group(parent, x = 0, y = 0, z = 0) {
    const g = new T.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function add(parent, shape, color, x, y, z, w, h, d = w) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: 0.8 }));
    const m = new T.Mesh(shape, materials.get(color));
    m.position.set(x, y, z);
    m.scale.set(w, h, d);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  const sightline = course.sightline ||= new T.Plane();
  if (hole.worldForest) {
    course.forest ||= courseForest(hole.worldForest,sightline);
    course.forest.focus(hole);
    scene.add(course.forest.root);
  }
  const breeze = landscape(scene, hole, physics, sightline, track);
  trailLog(scene, hole);
  function teePad(parent, depth) {
    add(parent, box, 0x776148, 0, 0.05 - depth / 2, 1, 2.35, depth, 4.35);
    add(parent, box, hole.height ? 0x42744c : 0x9a895b, 0, 0.05, 1, 2.28, 0.012, 4.24);
    add(parent, box, 0xf2da99, 0, 0.059, -0.98, 2.24, 0.01, 0.05);
  }
  const startPad = group(scene);
  teePad(startPad, 0.08);
  track?.marker(startPad, 'tee:' + (hole.n === '8A' ? '8B' : hole.frame.id));
  if (hole.nextTee) {
    const { x, y, z, yaw } = hole.nextTee;
    const pad = group(scene, x, y, -z);
    pad.rotation.y = yaw;
    teePad(pad, 0.45);
    track?.marker(pad, 'tee:9');
  }
  const basketY = ground(hole, hole.x, hole.z);
  const basket = group(scene, hole.x, basketY, -hole.z);
  track?.marker(basket, 'basket:' + hole.frame.id);
  const visitors =
    homeward && hole.id === 8
      ? homeward(basket, group, add, box, (x, z) => ground(hole, hole.x + x, hole.z - z) - basketY)
      : null;
  const steel = 0x82909b,
    gold = 0xffb000;
  add(basket, tube, steel, 0, 1, 0, 0.045, 2);
  add(basket, tube, gold, 0, 1.69, 0, 0.48, 0.19);
  add(basket, tube, steel, 0, 0.59, 0, 0.39, 0.045);
  const ring = new T.TorusGeometry(0.47, 0.022, 6, 32);
  add(basket, ring, gold, 0, 0.85, 0, 1, 1).rotation.x = pi / 2;
  // Inactive pins are scenery, never a scoring sensor. The active basket
  // keeps its individual chain links. Use low-detail silhouettes further away.
  for (const { id, target, pad, yaw, showTarget, showPad } of hole.markers || []) {
    if (id === hole.frame.id) continue;
    if (showPad && id !== '8A' && !(id === '8B' && hole.n === '8A') &&
        !(hole.nextTee && id === '9')) {
      const platform = group(scene,pad.x,ground(hole,pad.x,pad.z),-pad.z);
      platform.rotation.y = yaw;
      teePad(platform,0.32);
      track?.marker(platform, 'tee:' + id);
    }
    if (!showTarget) continue;
    const other = group(scene,target.x,ground(hole,target.x,target.z),-target.z);
    track?.marker(other, 'basket:' + id);
    add(other,tube,steel,0,1,0,0.045,2);
    add(other,tube,gold,0,1.69,0,0.48,0.19);
    add(other,tube,steel,0,0.73,0,0.45,0.18);
    add(other,tube,0xa4aeae,0,1.2,0,0.22,0.77);
  }
  const chains = group(basket, 0, 1.59, 0);
  // Alternating steel links share one geometry and move with the impact.
  const links = new T.InstancedMesh(
    new T.TorusGeometry(0.019, 0.0055, 5, 12),
    new T.MeshStandardMaterial({ color: 0xd7e0e4, metalness: 0.32, roughness: 0.42 }),
    18 * 19,
  );
  chains.add(links);
  const link = new T.Object3D();

  const up = vec(0, 1, 0);
  const radial = vec(1, 0, 0);
  const direction = vec(0, 0, 0);
  for (let i = 0; i < 18; i++) {
    const a = (i * pi) / 9;
    const wire = group(basket);
    wire.rotation.y = a;
    add(wire, tube, steel, 0.425, 0.72, 0, 0.014, 0.28).rotation.z = -0.31;
    radial.set(1, 0, 0).applyAxisAngle(up, a);
    direction.copy(radial).multiplyScalar(0.33);
    direction.y = 0.84;
    direction.normalize();
    for (let j = 0; j < 19; j++) {
      const t = j / 18;
      link.position.copy(radial).multiplyScalar(0.405 - 0.33 * t);
      link.position.y = -0.84 * t;
      link.quaternion.setFromUnitVectors(up, direction);
      link.rotateY(a + (j % 2 ? pi / 2 : 0) + 0.38);
      link.scale.set(1, 1.67, 1);
      link.updateMatrix();
      links.setMatrixAt(i * 19 + j, link.matrix);
    }
  }
  add(basket, tube, steel, 0, 2.1, 0, 0.018, 0.94);
  const flag = add(basket, box, 0xff4819, 0.32, 2.4, 0, 0.64, 0.36, 0.02);

  return { group, add, box, tube, basket, basketY, chains, flag, up, visitors, materials, light, updateSun, sightline, breeze, sky };
}

export function renderFairway(host, pin, hole, finish, options) {
  const { onSettled, together, practice, homeward, players, angles } = options;
  const course = options.course || {};
  const renderer = course.renderer ||= new T.WebGLRenderer({ antialias: true });
  // Only the chase camera positions the foreground clipping plane. The
  // editor's free camera must show scenery on both sides of the fairway.
  renderer.localClippingEnabled = !!hole.height;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.7));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  if (renderer.domElement.parentNode !== host) host.appendChild(renderer.domElement);
  const scene = course.scene ||= new T.Scene();
  const camera = new T.PerspectiveCamera(48, 1, 0.05, 920);
  const physics = createPhysics(hole);
  const { group, add, box, tube, basket, basketY, chains, flag, up, visitors, materials, light, updateSun, sightline, breeze, sky } =
    buildScenery(scene, camera, renderer, hole, course, physics, homeward);

  const team = players?.(scene, group, hole);
  const player = team ? null : createGolfer(scene, group, options.model);
  let pose = player,
    pair,
    story,
    computer = false,
    paired;
  if (together && hole.n === '8B') pair = together(scene, group, hole, player);
  const playtime = hole.district && schoolyard(scene, hole);
  const practicePutt = practice?.(scene, group, hole);
  const origin = vec(0, 0, 0);
  const navy = 0x122843,
    white = 0xfaf2da;
  const disc = group(scene);
  const rim = add(disc, tube, bag[0].color, 0, 0, 0, 0.124, 0.021);
  add(disc, tube, white, 0, 0.011, 0, 0.073, 0.004);
  add(disc, box, navy, 0, 0.015, 0, 0.112, 0.003, 0.027);
  const dotLimit = 58;
  const dotPosition = new T.Vector3();
  const dotMatrix = new T.Matrix4();
  const dots = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({ color: 0xfffce1, transparent: true }),
    dotLimit,
  );
  dots.instanceMatrix.setUsage(T.DynamicDrawUsage);
  dots.frustumCulled = false;
  scene.add(dots);

  // The ticks rotate around the aim point to show the disc's tilt.
  const sight = new T.Sprite(new T.SpriteMaterial({ map: aimMarkerTexture(), fog: false }));
  sight.visible = false;
  scene.add(sight);
  const sightPath = [new T.Vector3(), new T.Vector3()];
  function alignSight(plan, lie) {
    const { start, velocity } = launch(hole, plan, lie);
    const direction = new T.Vector3().copy(velocity).normalize();
    sightPath[0].copy(start).addScaledVector(direction, 1);
    sightPath[1].copy(start).addScaledVector(direction, 8);
    sight.position.copy(position(sightPath[1]));
    sight.material.rotation = -plan.lean * pi / 180;
  }

  function animatePreview(points, seconds) {
    // Fractional sample spacing keeps the line continuous as power changes.
    const last = points.length - 1;
    const spacing = sight.visible ? 1 / 6 : Math.max(2.5, last / dotLimit);
    const phase = (seconds * 2) % 1;
    let count = 0;
    for (let i = 0; i < dotLimit; i++) {
      const sample = (i + phase) * spacing;
      if (sample >= last) break;
      const k = Math.floor(sample);
      const a = points[k],
        b = points[k + 1],
        t = sample - k;
      dotPosition.set(
        T.MathUtils.lerp(a.x, b.x, t),
        T.MathUtils.lerp(a.y, b.y, t),
        -T.MathUtils.lerp(a.z, b.z, t),
      );
      // Taper the ends so dots don't pop in or pile up at the landing point.
      const fade = T.MathUtils.smoothstep(Math.min(sample, last - sample) / spacing, 0, 0.65);
      const r = (0.021 + dotPosition.distanceTo(origin) * 0.00155) * fade;
      dots.setMatrixAt(count++, dotMatrix.makeScale(r, r, r).setPosition(dotPosition));
    }
    dots.count = count;
    dots.instanceMatrix.needsUpdate = true;
  }

  const trailBuffer = new T.BufferGeometry();
  const trailVertices = new T.BufferAttribute(new Float32Array(39 * 3), 3);
  trailBuffer.setAttribute('position', trailVertices);
  const tail = new T.Line(trailBuffer, new T.LineBasicMaterial({ color: 0xfff6a5 }));
  tail.frustumCulled = false;
  scene.add(tail);
  let settings,
    shot,
    lieNow,
    start = null,
    ended = false,
    frame,
    sound;
  const clock = performance.now();
  let previous = clock;
  let cameraDepth,
    finale,
    settled = false,
    skip = false;
  let view;
  const terrain = (x, z) => ground(hole, x, z);
  function framePutt() {
    view = puttView(origin, basket.position, camera, settings.straddle?.side || pose.throwSide, terrain);
  }
  function configure(s, path, preview, lie, bot = false, playingTogether = bot) {
    if (playingTogether && together) pair ||= together(scene, group, hole, player);
    computer = bot;
    paired = playingTogether;
    pose = team ? team.select(s.player, lie) : bot ? pair.companion : player;
    pose.root.visible = true;
    story = null;
    pair?.begin(null);
    disc.visible = true;
    const release = s.straddle || lie;
    origin.set(release.x, stanceHeight(hole, release), -release.z);
    settings = s;
    if (s.style === 'PUTT') framePutt();
    lieNow = lie;
    shot = path;
    start = null;
    chains.rotation.x = 0;
    ended = false;
    finale = null;
    renderer.domElement.style.opacity = '1';
    settled = skip = false;
    tail.visible = false;
    sight.visible = preview === 'short' && s.style !== 'PUTT';
    dots.visible = s.style !== 'PUTT' && (preview === true || sight.visible);
    if (dots.visible) alignSight(s, lie);
    rim.material.color.set(bag[s.disc].color);
  }
  const viewport = new T.Vector2();
  function resize() {
    const { clientWidth: w, clientHeight: h } = host;
    viewport.set(w, h);
    const size = T.MathUtils.clamp(720 / h, 0.7, 1.6);
    sight.scale.set(size, size / 4, 1);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.85 ? 64 : 48;
    camera.setViewOffset(w, h, 0, h * (h < 570 ? 0.11 : 0.013), w, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    if (settings?.style === 'PUTT') framePutt();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const hand = vec(0, 0, 0);
  let released = false,
    charge = 0;
  function animate(now) {
    frame = requestAnimationFrame(animate);
    if (!settings && !story) return;
    const idle = Math.max(0, now - clock) / 1000;
    breeze(idle);
    playtime?.(idle);
    practicePutt?.(idle, !!story);
    if (story) {
      const target = vec(0, 0, 0);
      const complete = (team || pair).draw(now, camera, target, skip);
      camera.lookAt(target);
      sky.position.copy(camera.position);
      updateSun(target);
      sightline.constant = 1000;
      pin.hidden = true;
      renderer.render(scene, camera);
      if (!settled && (complete || skip)) {
        settled = true;
        onSettled(story);
      }
      return;
    }

    const time = start === null ? 0 : Math.max(0, (now - start) / 1000);
    const delta = T.MathUtils.clamp((now - previous) * 0.001, 0, 0.1);
    previous = now;
    const spin = spinDirection(settings.style) === 'cw' ? 1 : -1;
    const yaw = (-settings.aim * pi) / 180;
    team?.idle(idle);
    pair?.idle(idle, computer, paired ? lieNow : null, delta);
    if (!finale) pose(origin, yaw, settings, idle, charge, time, hand, delta);
    flag.rotation.y = 0.19 * Math.sin(idle * 4);
    const flight = Math.max(0, time - RELEASE);
    const moving = time >= RELEASE;
    if (moving && !ended) shot = physics.advance(flight, sound);
    const pts = shot.points;
    const at = moving ? pts.length - 1 : 0;
    const p = pts[at];
    const pos = position(p);
    if (dots.visible) animatePreview(sight.visible ? sightPath : pts, idle);
    if (!moving) disc.position.copy(hand);
    else {
      if (!released) {
        released = true;
        sound('throw');
      }
      disc.position.copy(pos);
      tail.visible = !shot.result;
      const length = Math.min(39, at + 1);
      for (let j = 0; j < length; j++) {
        const v = pts[at - j];
        trailVertices.setXYZ(j, v.x, v.y, -v.z);
      }
      trailVertices.needsUpdate = true;
      trailBuffer.setDrawRange(0, length);
    }
    disc.rotation.set(((moving ? 0 : settings.pitch) * pi) / 180, yaw, (-p.bank * pi) / 180, 'YXZ');
    const putting = settings.style === 'PUTT';
    if (putting && !moving) {
      // Tip the putter on the downstroke, returning to flat at release.
      disc.rotateZ(-0.62 * pose.throwSide * T.MathUtils.smoothstep(1.36 - (hand.y - origin.y), 0, 0.64));
    }
    if (moving && p.rotation) {
      const q = p.rotation;
      disc.quaternion.set(-q.x, -q.y, q.z, q.w);
    } else disc.rotateY(-flight * spin * 22);
    // Replays know the impact time in advance. Negative elapsed time amplifies the swing.
    if (moving && shot.chainOutAt !== undefined && flight >= shot.chainOutAt) {
      const after = flight - shot.chainOutAt;
      chains.rotation.x = Math.sin(after * 30) * 0.2 * Math.exp(-after * 4);
    }
    if (moving && shot.result) {
      if (!ended) shot.duration = flight;
      const after = flight - shot.duration;
      if (!ended) {
        ended = true;
        if (shot.result === 'Chains!') sound(shot.result);
        finish(shot, computer);
      }
      if (shot.result === 'Chains!') {
        chains.rotation.x = Math.sin(after * 30) * 0.32 * Math.exp(-after * 4);
        disc.position.lerp(vec(hole.x + 0.13, basketY + 0.65, -hole.z), Math.min(after * 4, 1));
        disc.rotation.z *= Math.max(0, 1 - after * 4);
      } else disc.position.y = p.y;
    }
    const follow = ease(Math.min(flight / 0.54, 1));
    let target;
    if (putting) {
      const shotView = followPutt(view, basket.position, disc.position, follow, terrain);
      camera.position.copy(shotView.position);
      target = shotView.target;
    } else {
      const narrow = camera.aspect < 0.85;
      // Raise the view over downhill lips and leave space below the feet uphill.
      const overlook = T.MathUtils.smoothstep(-settings.pitch, 0, 8);
      // Let the camera see over the ridge when looking back toward Erikslund.
      const ridge =
        hole.n === '2'
          ? 1.95 *
            T.MathUtils.smoothstep(Math.cos(yaw + (117 * pi) / 180), 0.75, 0.96) *
            (1 - T.MathUtils.smoothstep(origin.length(), 0, 12))
          : 0;
      const uphill = T.MathUtils.smoothstep(settings.pitch, 4, 16);
      const depth =
        (narrow ? 4.9 : 5.55) +
        (settings.style === 'RHFH' ? 0 : 0.9) +
        1.2 * overlook +
        1.45 * uphill;
      cameraDepth = T.MathUtils.damp(cameraDepth ?? depth, depth, 14, delta);
      const base = vec(
        pose.throwSide * (narrow ? 0.06 : 0.48),
        (narrow ? 2.2 : 1.97) + 1.65 * overlook + ridge,
        cameraDepth,
      )
        .applyAxisAngle(up, yaw)
        .add(origin);
      target = vec(0, 1.85 + Math.tan(((settings.pitch - 4) * pi) / 180) * (10 - 5 * uphill), -8)
        .applyAxisAngle(up, yaw)
        .add(origin);
      target.y += ridge * 0.5;
      const chase = vec(0.4, 1.32, 3.48).applyAxisAngle(up, yaw).add(pos);
      camera.position.copy(base.lerp(chase, follow));
      target.lerp(vec(0, -0.22, -1.38).applyAxisAngle(up, yaw).add(pos), follow);
      camera.position.y = Math.max(
        camera.position.y,
        ground(hole, camera.position.x, -camera.position.z) + 0.55,
      );
    }
    if (visitors) {
      const scored = moving && ended && shot.result === 'Chains!';
      const elapsed = flight - shot.duration - 0.9;
      if (scored) {
        // Switch camera and player position while the canvas is fully faded out.
        const opacity =
          elapsed < 0
            ? 1 - T.MathUtils.smoothstep(elapsed, -0.42, -0.04)
            : T.MathUtils.smoothstep(elapsed, 0.03, 0.53);
        renderer.domElement.style.opacity = skip ? '1' : String(opacity);
      }
      if (scored && (elapsed >= 0 || skip)) {
        finale ||= visitors.sequence(pose);
        const finished = finale(skip ? 60 : elapsed, idle, camera, target);
        if (finished && !settled) {
          settled = true;
          onSettled();
        }
      } else visitors.idle(idle);
    }
    updateSun(target);
    if (hole.height) {
      // Dense forest can put a tree between the player and the chase camera.
      const forward = vec(0, 0, -1).applyAxisAngle(up, yaw);
      const focus = origin.clone().lerp(pos, follow).addScaledVector(forward, -0.72);
      sightline.setFromNormalAndCoplanarPoint(forward, focus);
      // A long approach can put the ninth tee between the putt camera and Anna.
      if (pair && hole.nextTee && putting) {
        const offset = pair.companion.root.position.clone().sub(origin);
        if (offset.dot(forward) < -0.5 && Math.abs(offset.cross(forward).y) <= 2) pair.hidePractice();
      }
    }
    camera.lookAt(target);
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    const mark = vec(hole.x, basketY + 2.8, -hole.z).project(camera);
    pin.style.left = Math.max(10, Math.min(90, 50 + mark.x * 50)) + '%';
    // Keep the distance badge above the short guide when aiming at the basket.
    if (dots.visible) {
      const tip = dotPosition.copy(sight.position).project(camera);
      const dx = Math.abs(mark.x - tip.x) * viewport.x / 2;
      const dy = (mark.y - tip.y) * viewport.y / 2;
      if (sight.visible && dx < 60 && Math.abs(dy) < 50) {
        mark.y = Math.max(mark.y, tip.y + 44 / viewport.y);
      }
      if (angles && !angles.hidden) {
        // Leave space for the distance badge and keep the sight itself clear.
        const y = (1 - tip.y) * viewport.y / 2;
        const above = y - (dx < 130 ? Math.max(90, dy + 66) : 58);
        angles.style.top = (above < 65 ? y + 30 : above) + 'px';
        angles.style.left = (50 + tip.x * 50) + '%';
      }
    }
    pin.style.top = 50 - mark.y * 50 + '%';
    pin.hidden = moving || mark.z > 1 || Math.abs(mark.x) > 0.94;
    renderer.render(scene, camera);
  }
  frame = requestAnimationFrame(animate);
  return {
    configure,
    finishFlight() {
      if (start !== null && !ended) start = performance.now() - 13000;
    },
    flower(show) {
      if (show) pair ||= together(scene, group, hole, player);
      if (pair) pair.flower.visible = show;
    },
    story(next) {
      if (next.watched && story?.kind === next.kind) return;
      if (story === next) return;
      if (!team) pair ||= together(scene, group, hole, player);
      story = next;
      (team || pair).begin(next);
      settled = skip = false;
      sight.visible = dots.visible = disc.visible = tail.visible = false;
    },
    skipEnding() {
      skip = true;
    },
    showBasket(result) {
      if (ended) return;
      configure(result.settings, result, false, result.points[0]);
      start = performance.now() - 1000 * (result.duration + 2);
      released = ended = true;
      skip = settled = true;
    },
    charging(value) {
      charge = value;
    },
    record: physics.record,
    launch(play, recording) {
      if (recording) physics.replay(recording);
      else physics.start(settings, lieNow);
      sound = play;
      start = performance.now();
      released = false;
      sight.visible = dots.visible = false;
    },
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (course.forest) scene.remove(course.forest.root);
      disposeGroup(scene);
      materials.forEach((m) => m.dispose());
      light.shadow.dispose();
      physics.dispose();
      if (!options.course) disposeCourse(course);
    },
  };
}
