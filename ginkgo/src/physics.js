import R from '@dimforge/rapier3d-compat';
import { Vector3, Quaternion, MathUtils } from 'three';
import { air, launch, DT, flightSteps, center, width, distance, ground } from './course';
import { surface } from './taby';

let ready;
export const loadPhysics = () => (ready ||= R.init());
const materials = {
  soil: [0.95, 0.09],
  path: [0.62, 0.29],
  creek: [1, 0],
  grass: [0.78, 0.14],
  rock: [0.44, 0.63],
  trunk: [0.58, 0.43],
  branch: [0.38, 0.35],
  metal: [0.26, 0.72],
  chains: [0.7, 0],
  brush: [1, 0],
};
const up = new Vector3(0, 1, 0);
const mass = 0.175;
// Rapier uses the upper 16 bits for membership and the lower 16 for the filter.
// Only branches and crowns belong exclusively to group 2.
const foliageGroup = 0x0002ffff;
const skipFoliage = 0xffff0001;

// Physics uses positive Z down the fairway. The renderer mirrors Z.
export function createPhysics(h, random = Math.random) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  const stepTime = DT;
  world.timestep = stepTime;
  world.integrationParameters.maxCcdSubsteps = 6;
  const events = new R.EventQueue(true),
    surfaces = new Map(),
    treeIds = new Map();
  // Cache descriptions, not live Rapier colliders, for distant scenery. A
  // one-cell margin exceeds the largest tree crown, branch or editable rock.
  const sectors = new Map(), active = new Map();
  let indexing = false, lastSector;
  const sector = (x,z) => x + 65536*z;
  function streamScenery(p) {
    if (!sectors.size) return;
    const x = Math.floor(p.x/16), z = Math.floor(p.z/16);
    if (lastSector === sector(x,z)) return;
    lastSector = sector(x,z);
    const keep = new Set();
    for (let i=x-1;i<=x+1;i++) for(let j=z-1;j<=z+1;j++){
      const id=sector(i,j);
      const list=sectors.get(id);
      if (!list) continue;
      keep.add(id);
      if (!active.has(id)) active.set(id, list.map(args=>add(...args)));
    }
    for (const [id,pieces] of active) if (!keep.has(id)) {
      for(const c of pieces) {
        surfaces.delete(c.handle);
        treeIds.delete(c.handle);
        world.removeCollider(c,false);
      }
      active.delete(id);
    }
  }
  function add(type, shape, x, y, z, tree) {
    if (indexing) {
      const id=sector(Math.floor(x/16),Math.floor(z/16));
      if(!sectors.has(id)) sectors.set(id,[]);
      sectors.get(id).push([type,shape,x,y,z,tree]);
      return;
    }
    const [friction, bounce] = materials[type];
    const c = world.createCollider(
      shape
        .setTranslation(x, y, z)
        .setFriction(friction)
        .setRestitution(bounce)
        .setRestitutionCombineRule(R.CoefficientCombineRule.Max),
    );
    surfaces.set(c.handle, type);
    if (tree) treeIds.set(c.handle, tree.x + ',' + tree.z);
    return c;
  }
  if (h.district) {
    for (const { x, y, z, width, depth, height, kind, yaw } of h.district.lots) {
      if (kind === 'pitch') continue;
      const block = R.ColliderDesc.cuboid(width / 2, height / 2 + 1, depth / 2).setRotation(
        new Quaternion().setFromAxisAngle(up, -yaw),
      );
      add('rock', block, x, y + height / 2 - 1, z);
    }
    for (const { x, y, z } of h.district.lamps)
      add('metal', R.ColliderDesc.cylinder(2.65, 0.06), x, y + 2.35, z);
  }
  indexing = !!h.courseMap;
  for (const t of h.trees) {
    const height = t.height * (t.broad ? 0.65 : 0.83);
    if (t.species) {
      // Passing through a crown takes speed off the disc like heavy brush.
      const bottom = t.canopyBase / t.height;
      const top = 0.91;
      add(
        'brush',
        R.ColliderDesc.cylinder((t.height * (top - bottom)) / 2, t.crown * 0.76).setSensor(true).setCollisionGroups(foliageGroup),
        t.x,
        t.base + (t.height * (top + bottom)) / 2,
        t.z,
      );
    }
    for (let i = 0; i < 3; i++)
      add(
        'trunk',
        R.ColliderDesc.cylinder(height / 6, t.radius * (1 - (0.77 * (i + 0.5)) / 3)),
        t.x,
        t.base - 0.23 + (height * (i + 0.5)) / 3,
        t.z,
        t,
      );
  }
  for (const b of h.branches) {
    const dir = new Vector3(b.dx, b.dy, b.dz);
    add(
      'branch',
      R.ColliderDesc.capsule(dir.length() / 2, b.radius || 0.058).setCollisionGroups(foliageGroup).setRotation(
        new Quaternion().setFromUnitVectors(up, dir.normalize()),
      ),
      b.x + b.dx / 2,
      b.y + b.dy / 2,
      b.z + b.dz / 2,
      b,
    );
  }
  for (const { x, y, z, r } of h.stones || []) {
    if (h.height) add('rock', R.ColliderDesc.ball(r), x, y, z);
    else add('rock', R.ColliderDesc.ball(r * 0.82), x, y - 0.16 * r, z);
  }
  for (const {id,target,showTarget} of h.markers || []) {
    if (id === h.frame.id || !showTarget) continue;
    const y = ground(h,target.x,target.z);
    add('metal', R.ColliderDesc.cylinder(1,0.045),target.x,y+1,target.z);
    add('metal', R.ColliderDesc.cylinder(0.09,0.48),target.x,y+1.69,target.z);
    add('metal', R.ColliderDesc.cylinder(0.09,0.45),target.x,y+0.73,target.z);
  }
  for (const { x, y, z, r } of h.brush || [])
    add('brush', R.ColliderDesc.ball(r).setSensor(true), x, y + 0.36 * r, z);
  indexing = false;
  const y = ground(h, h.x, h.z);
  add('metal', R.ColliderDesc.cylinder(0.31, 0.045), h.x, y + 0.31, h.z);
  add('metal', R.ColliderDesc.cylinder(0.09, 0.48), h.x, y + 1.69, h.z);
  add('metal', R.ColliderDesc.cylinder(0.03, 0.42), h.x, y + 0.61, h.z);
  add('chains', R.ColliderDesc.cylinder(0.47, 0.37).setSensor(true), h.x, y + 1.13, h.z);
  // Use thick triangular prisms under the moving disc. An infinitely thin
  // triangle can be crossed between solver iterations by the thin rim.
  let terrain;
  const tiles = new Map();
  let hardSkip = false;
  function tuneGround(collider) {
    const type = surfaces.get(collider.handle);
    if (type !== 'path' && type !== 'rock') return;
    const [friction, bounce] = materials[type];
    collider.setFriction(hardSkip ? friction * 0.65 : friction);
    collider.setRestitution(hardSkip ? bounce + 0.2 : bounce);
  }
  function updateTiles(p) {
    if (!terrain) return;
    const { vertices, indices, nx, nz, x0, z0, dx, dz } = terrain;
    const col = Math.floor((p.x - x0) / dx),
      row = Math.floor((p.z - z0) / dz);
    if (col === terrain.col && row === terrain.row) return;
    terrain.col = col;
    terrain.row = row;
    const nearby = new Set();
    for (let j = Math.max(0, row - 1); j <= Math.min(nz - 1, row + 1); j++) {
      for (let i = Math.max(0, col - 1); i <= Math.min(nx - 1, col + 1); i++) {
        const tile = j * nx + i;
        nearby.add(tile);
        if (tiles.has(tile)) continue;
        const pieces = [];
        for (let k = 0; k < 2; k++) {
          const hull = [];
          const start = tile * 6 + k * 3;
          const a = indices[start] * 3;
          const x = vertices[a],
            y = vertices[a + 1],
            z = -vertices[a + 2];
          for (let l = 0; l < 3; l++) {
            const offset = indices[start + l] * 3;
            const u = vertices[offset] - x,
              v = vertices[offset + 1] - y,
              w = -vertices[offset + 2] - z;
            hull.push(u, v, w, u, v - 2, w);
          }
          const mx = x0 + (i + 0.5) * dx, mz = z0 + (j + 0.5) * dz;
          const type = h.height ? surface(h,mx,mz) : h.bedrock?.(mx,mz) ? 'rock' : 'grass';
          const piece = add(type, R.ColliderDesc.convexHull(new Float32Array(hull)), x, y, z);
          if (hardSkip) tuneGround(piece);
          pieces.push(piece);
        }
        tiles.set(tile, pieces);
      }
    }
    for (const [id, pieces] of tiles) {
      if (nearby.has(id)) continue;
      for (const c of pieces) {
        surfaces.delete(c.handle);
        world.removeCollider(c, false);
      }
      tiles.delete(id);
    }
  }
  let disc, flight, lie, shot, hit, rest, step, brush, lastSound;
  let firstTree;
  function resetFlight(settings, origin) {
    firstTree = null;
    if (disc) world.removeRigidBody(disc);
    lie = origin;
    flight = launch(h, settings, lie);
    // Nearby ground tiles can survive a turn change. Leave rocks above ground and walls alone.
    const skip = !!settings.hardSkip && !flight.putt;
    if (skip !== hardSkip) {
      hardSkip = skip;
      for (const pieces of tiles.values()) pieces.forEach(tuneGround);
    }
    const { x, y, z } = flight.start;
    disc = world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setCcdEnabled(true));
    world.createCollider(
      R.ColliderDesc.roundCylinder(0.006, 0.104, 0.005)
        .setCollisionGroups(settings.forest ? skipFoliage : 0xffffffff)
        .setMass(mass)
        .setRestitution(0.07)
        .setFriction(0.48)
        .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS),
      disc,
    );
    disc.setLinvel(flight.velocity, true);
    disc.setAngvel({ x: 0, y: flight.spin * (flight.putt ? 12 : 47), z: 0 }, true);
    shot = { points: [{ x, y, z, bank: flight.lean }], settings, travel: 0 };
    hit = false;
    rest = 0;
    step = 0;
    brush = 0;
    lastSound = -30;
  }
  // Bias the first tree kick toward the local fairway without adding speed.
  // Leave a rebound alone if it is already heading back at a better angle.
  function champLuck() {
    const p = disc.translation();
    const offset = center(h, p.z) - p.x;
    const v = disc.linvel();
    const speed = Math.hypot(v.x, v.z);
    const target = Math.min(speed * 0.65, Math.abs(offset) * 1.5);
    if (Math.abs(offset) < 0.5 || speed < 0.5 || v.x * Math.sign(offset) >= target) return;
    if (random() >= shot.settings.champLuck) return;
    v.x = Math.sign(offset) * target;
    v.z = Math.sign(v.z) * Math.min(Math.abs(v.z), Math.sqrt(speed * speed - target * target));
    disc.setLinvel(v, true);
    shot.champLuck = true;
  }
  function tick(sound) {
    if (shot.result) return;
    const v = disc.linvel(),
      a = air(flight, v, step * stepTime);
    if (!hit) {
      // Airborne spin stabilizes the bank. Contact hands all axes to Rapier.
      const q = new Quaternion().setFromAxisAngle(
        new Vector3(-flight.dx, 0, -flight.dz),
        (a.bank * Math.PI) / 180,
      );
      disc.setRotation(
        q.multiply(new Quaternion().setFromAxisAngle(up, step * stepTime * disc.angvel().y)),
        true,
      );
      disc.applyImpulse(
        { x: mass * stepTime * a.x, y: mass * stepTime * a.y, z: mass * stepTime * a.z },
        true,
      );
    }
    if (brush)
      disc.applyImpulse({ x: -v.x * 0.04 * mass, y: -v.y * 0.02 * mass, z: -v.z * 0.04 * mass }, true);
    const position = disc.translation();
    streamScenery(position);
    updateTiles(position);
    world.step(events);
    step++;
    events.drainCollisionEvents((one, two, enter) => {
      const type = surfaces.get(one) || surfaces.get(two);
      if (!type) return;
      if (type === 'brush') brush = Math.max(0, brush + (enter ? 1 : -1));
      // Let Rapier resolve the impact before adjusting the outgoing velocity.
      if (!enter) {
        if (firstTree === one || firstTree === two) {
          firstTree = null;
          champLuck();
        }
        return;
      }
      if (type === 'trunk' || type === 'branch') {
        if (shot.treeDistance == null && shot.settings.champLuck)
          firstTree = surfaces.has(one) ? one : two;
        shot.tree ??= treeIds.get(one) || treeIds.get(two);
        shot.treeDistance ??= distance(lie, disc.translation());
      }
      // Only the uninterrupted flight counts toward shot-shape challenges.
      shot.airCount ??= shot.points.length;
      if (type === 'chains') {
        if (shot.chainOutAt !== undefined) return;
        if (flight.putt) {
          // The sensor trips at the front of the chains. Measure the incoming
          // line's sideways miss, not the distance from that first contact to the pole.
          const p = disc.translation();
          const speed = Math.hypot(v.x, v.z);
          const dx = speed ? v.x / speed : flight.dx;
          const dz = speed ? v.z / speed : flight.dz;
          const offset = (p.x - h.x) * dz - (p.z - h.z) * dx;
          const edge = MathUtils.smoothstep(Math.abs(offset), 0.1, 0.43) * (shot.settings.edgeRisk ?? 1);
          // On tap-ins the disc can enter the sensor high, before its arc descends.
          const height =
            MathUtils.smoothstep(distance(lie, h), 2.5, 4) *
            MathUtils.smoothstep(Math.abs(p.y - y - 1.13), 0.31, 0.48);
          // The center always holds. Outer links can catch or shed the rim.
          const risk = 1 - (1 - edge) * (1 - height);
          if (risk > 0 && random() < risk) {
            const side = Math.sign(offset) * (1.1 + 0.23 * speed);
            const rebound = -0.17 * speed;
            disc.setLinvel(
              {
                x: dz * side + dx * rebound,
                z: -dx * side + dz * rebound,
                y: Math.min(0.65, v.y * 0.2 + 0.45),
              },
              true,
            );
            disc.setAngvel({ x: 4 * dz, y: 8, z: -4 * dx }, true);
            hit = true;
            shot.chainOutAt = step * stepTime;
            sound('chain-out');
            return;
          }
        }
        shot.result = 'Chains!';
        return;
      }
      if (step > 1 && step - lastSound > 12 && (!hit || Math.abs(v.y) > 1.3)) {
        sound(type);
        lastSound = step;
      }
      const soft = ['grass', 'soil', 'creek', 'path'].includes(type);
      if (!soft) shot.contact = type;
      if (type === 'brush') return;
      hit = true;
      let damping = type === 'soil' ? 4 : type === 'creek' ? 12 : soft ? 2.6 : 0.33;
      // Keep forward momentum between bounces on hard ground.
      if (hardSkip && type === 'path') damping *= 0.45;
      if (shot.settings.downhillGrip && (soft || type === 'rock')) {
        // Sample the grade in the direction of travel, so uphill and level shots stay unchanged.
        const p = disc.translation();
        const speed = Math.hypot(v.x, v.z);
        if (speed > 0.34) {
          const drop = ground(h, p.x, p.z) - ground(h, p.x + v.x / speed, p.z + v.z / speed);
          damping += 2.5 * MathUtils.smoothstep(drop, 0.02, 0.18);
        }
      }
      if (!flight.putt && (type === 'grass' || type === 'soil')) {
        // Preserve rim rotation on banked landings. Flat throws still slide to a stop.
        disc.setAngularDamping(1.6);
        disc.setLinearDamping(damping * 0.55);
      } else {
        disc.setAngularDamping(soft ? 6 : 1.5);
        disc.setLinearDamping(damping);
      }
    });
    const p = disc.translation();
    const point = { ...p, rotation: disc.rotation(), bank: a.bank };
    shot.points.push(point);
    const vel = disc.linvel();
    rest = hit && Math.hypot(vel.x, vel.y, vel.z) < 0.34 ? rest + 1 : 0;
    if (p.y < (h.height ? -55 : -35)) {
      shot.result = 'Out of bounds';
      shot.end = lie;
      shot.travel = distance(lie, p);
      return;
    }
    if (rest > 25 || step > flightSteps || disc.isSleeping()) {
      if (shot.chainOutAt !== undefined) shot.result = 'Chain out';
      shot.result ||= shot.contact
        ? shot.contact + ' hit'
        : Math.abs(p.x - center(h, p.z)) > width(h, p.z)
          ? 'Rough'
          : 'Fairway';
    }
    if (shot.result) {
      shot.end = point;
      shot.travel = distance(lie, p);
    }
  }
  // Test restricted bot shots against the live colliders, then play back the
  // accepted trajectory so a second bounce or chain roll cannot change the lie.
  let playback;
  function start(settings, origin) {
    playback = null;
    if (!settings.minRemaining) return resetFlight(settings, origin);
    const miss = shot;
    const sounds = [];
    const record = (event) => sounds.push({ event, step });
    for (let power = settings.power; ; power = Math.max(0, power - 5)) {
      sounds.length = 0;
      resetFlight({ ...settings, power }, origin);
      while (!shot.result) tick(record);
      if (shot.result !== 'Chains!' && distance(h, shot.end) >= settings.minRemaining) {
        playback = { shot, sounds };
        return;
      }
      if (!power) {
        // On a steep downhill lie even minimum power can roll onto the green.
        // The discarded drive already cleared the distance limit.
        if (miss?.end && distance(h, miss.end) >= settings.minRemaining) {
          playback = { shot: { ...miss, settings }, sounds: [] };
          return;
        }
        throw new Error('No legal rethrow from this lie');
      }
    }
  }
  return {
    start,
    record(settings, origin) {
      start(settings, origin);
      const sounds = [];
      const capture = (event) => sounds.push({ event, step });
      while (!shot.result) tick(capture);
      return { shot, sounds };
    },
    replay(recording) {
      playback = { shot: recording.shot, sounds: [...recording.sounds] };
    },
    advance(time, sound) {
      if (playback) {
        const { shot: recorded, sounds } = playback;
        const frame = Math.floor(time / stepTime);
        while (sounds.length && sounds[0].step <= frame) sound(sounds.shift().event);
        if (frame >= recorded.points.length - 1) return recorded;
        return { settings: recorded.settings, points: recorded.points.slice(0, frame + 1), travel: 0, chainOutAt: recorded.chainOutAt };
      }
      while (!shot.result && step < Math.floor(time / stepTime)) tick(sound);
      return shot;
    },
    terrain(mesh) {
      const vertices = mesh.attributes.position.array;
      const { widthSegments: nx, heightSegments: nz } = mesh.parameters;
      terrain = {
        vertices,
        indices: mesh.index.array,
        nx,
        nz,
        x0: vertices[0],
        z0: -vertices[2],
        dx: vertices[3] - vertices[0],
        dz: vertices[2] - vertices[(nx + 1) * 3 + 2],
      };
    },
    stone(x, y, z, r) {
      add('rock', R.ColliderDesc.ball(r * 0.82), x, y - 0.16 * r, z);
    },
    shrub(x, y, z, r) {
      add('brush', R.ColliderDesc.ball(r).setSensor(true), x, y, z);
    },
    dispose() {
      events.free();
      world.free();
    },
  };
}
