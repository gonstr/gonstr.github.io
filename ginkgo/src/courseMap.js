import { center, clamp, ground, holes } from './course';
import { buildTaby, gridHeight } from './taby';
import { neighbourhood } from './erikslund';
import { alpineScatter } from './alpineScatter';
import { frameAt, frameFor } from './courseFrames';
import taby from './courseEdits/taby.json';
import homeward from './courseEdits/homeward.json';

export const published = { taby, homeward };
const sq = (n) => n * n;
const key = (x, y) => Math.floor(x / 16) + 65536 * Math.floor(y / 16);
const empty = [];
const relative = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Assign overlapping generated forests to the closest fairway once. Hand-placed
// gate trees belong to the course even when two throwing lanes meet.
export function makeAtlas(course, grid) {
  const real = course === 'taby';
  const source = real ? buildTaby(grid) : holes;
  const routes = source.map((h) => ({
    h,
    id: h.n || String(h.id + 1),
    frame: frameFor(h.n === '8A' ? source[7] : h),
  }));
  const items = new Map();
  const belts = new Map();
  const put = (item) => items.set(item.id, item);
  function owns(route, p) {
    if (!real) return true;
    let owner,
      best = Infinity;
    for (const other of routes) {
      if (other.id === '8A') continue;
      const { x, z } = other.frame.local(p.x, p.y);
      const depth = clamp(z, 0, other.h.z);
      const d = sq(z - depth) + sq(x - center(other.h, depth));
      if (d < best) {
        best = d;
        owner = other;
      }
    }
    return owner === route;
  }
  for (const route of routes) {
    const { h, id, frame } = route;
    put({ id: 'basket:' + id, kind: 'basket', hole: id, ...frame.world(h.x, h.z) });
    for (const tree of h.district?.backdrop || []) {
      if (belts.has(tree.index)) continue;
      const key = 'tree:' + id + ':belt-' + tree.index;
      belts.set(tree.index, key);
      put({
        id: key,
        kind: 'tree',
        hole: id,
        species: 'background',
        r: 0.21,
        height: tree.height,
        ...frame.world(tree.x, tree.z),
      });
    }
    if (id === '8A') continue;
    put({ id: 'tee:' + id, kind: 'tee', hole: id, ...frame.origin });
    const limbs = new Map();
    for (const b of h.branches) {
      const k = b.x + ',' + b.z;
      if (!limbs.has(k)) limbs.set(k, []);
      limbs.get(k).push(b);
    }
    const add = (kind, list) =>
      list.forEach((v, i) => {
        const p = frame.world(v.x, v.z);
        if (!v.gate && !owns(route, p)) return;
        const item = { id: kind + ':' + id + ':' + i, kind, hole: id, ...p, r: v.r || v.radius, original: v };
        if (kind === 'tree') {
          item.height = v.height;
          item.species = v.species || 'oak';
          item.limbs = (limbs.get(v.x + ',' + v.z) || []).map((b) => ({
            dx: frame.c * b.dx + frame.s * b.dz,
            dy: b.dy,
            dz: frame.s * b.dx - frame.c * b.dz,
            rise: b.y - v.base,
            radius: b.radius,
          }));
        }
        put(item);
      });
    add('tree', h.trees);
    add('rock', real ? h.stones : alpineScatter(h));
    add('brush', h.brush || []);
    (h.slabs || []).forEach(([off, z, r, ry], i) =>
      put({
        kind: 'ledge',
        id: 'ledge:' + id + ':' + i,
        hole: id,
        r,
        ry,
        height: 0,
        angle: frame.angle,
        ...frame.world(center(h, z) + off, z),
      })
    );
  }
  return { course, grid, routes, items, real, belts };
}

export function editedItems(atlas, changes) {
  const items = new Map(atlas.items);
  for (const [id, patch] of Object.entries(changes)) {
    if (patch === null) items.delete(id);
    else items.set(id, { ...items.get(id), ...patch, id });
  }
  return items;
}

export function routeFor({ frame, h, id }, items) {
  const tee = items.get('tee:' + frame.id),
    basket = items.get('basket:' + id);
  const local = frameAt(id, frame.angle, tee);
  const pin = local.local(basket.x, basket.y);
  const delta = frame.local(tee.x, tee.y);
  const moved = Math.abs(pin.z - h.z) + Math.abs(pin.x - h.x) + Math.abs(delta.x) + Math.abs(delta.z) > 1e-6;
  const line = (z) => {
    if (!moved) return center(h, z);
    const t = clamp(z / pin.z, 0, 1);
    return center(h, t * h.z) + (pin.x - h.x) * t;
  };
  return { tee, basket, pin, local, delta, line, moved };
}

// A short list per cell keeps sculpting independent of the number of samples
// in a course-wide brush stroke. Elevations and rock material use the same footprint.
export function terrainModel(atlas, items) {
  const cells = new Map();
  for (const item of items.values()) {
    const { kind, x, y, r, ry, angle = 0 } = item;
    if (!['hill', 'ledge', 'tee', 'basket'].includes(kind)) continue;
    const radius = Math.max(r || 5, ry || 0);
    const entry = { ...item, c: Math.cos(angle), s: Math.sin(angle) };
    for (let i = Math.floor((x - radius) / 16); i <= Math.floor((x + radius) / 16); i++) {
      for (let j = Math.floor((y - radius) / 16); j <= Math.floor((y + radius) / 16); j++) {
        const k = i + 65536 * j;
        if (!cells.has(k)) cells.set(k, []);
        cells.get(k).push(entry);
      }
    }
  }
  function weight(a, x, y) {
    const dx = x - a.x,
      dy = y - a.y;
    return 1 - sq((a.c * dx + a.s * dy) / a.r) - sq((a.s * dx - a.c * dy) / (a.ry || a.r));
  }
  function sculpt(x, y, base, owner) {
    for (const a of cells.get(key(x, y)) || empty) {
      if (!atlas.real && a.hole !== owner) continue;
      if (a.kind === 'hill' || a.kind === 'ledge') {
        const w = weight(a, x, y);
        if (w > 0) base += a.height * w * w;
      }
    }
    return base;
  }
  function elevation(x, y) {
    let height = sculpt(x, y, gridHeight(atlas.grid, x, y));
    for (const a of cells.get(key(x, y)) || empty) {
      if (a.kind !== 'tee' && a.kind !== 'basket') continue;
      const d = Math.hypot(x - a.x, y - a.y);
      const t = clamp((d - (a.kind === 'tee' ? 2.9 : 1.3)) / 2, 0, 1);
      if (t < 1) height = height * t + sculpt(a.x, a.y, gridHeight(atlas.grid, a.x, a.y)) * (1 - t);
    }
    return height;
  }
  function rock(x, y) {
    for (const a of cells.get(key(x, y)) || empty) if (a.kind === 'ledge' && weight(a, x, y) > 0) return true;
    return false;
  }
  function selectAt(x, y, owner, ids) {
    for (const a of cells.get(key(x, y)) || empty) {
      if (!atlas.real && a.hole !== owner) continue;
      if ((a.kind === 'hill' || a.kind === 'ledge') && weight(a, x, y) >= 0) ids.add(a.id);
    }
  }
  return { sculpt, elevation, rock, selectAt };
}

function plant(item, p, base, frame, treeList, branches) {
  const { original: t, height, species, r } = item;
  const scale = t ? height / t.height : 1;
  const oak = species === 'oak';
  const crown = t ? t.crown * scale : height * (oak ? 0.42 : 0.17);
  const tree = { ...t, ...p, height, crown, radius: r, base, objectId: item.id };
  if (oak) tree.broad = true;
  else
    Object.assign(tree, {
      species,
      firstTier: t?.firstTier || 0,
      canopyBase: t ? t.canopyBase * scale : height * (species === 'spruce' ? 0.24 : 0.53),
    });
  treeList.push(tree);
  const limbs =
    item.limbs ||
    Array.from({ length: 5 }, (_, i) => ({
      dx: Math.cos(i * 2.4) * crown * 0.7,
      dz: Math.sin(i * 2.4) * crown * 0.7,
      dy: height * (oak ? 0.3 : 0.08),
      rise: height * ((oak ? 0.28 : 0.35) + i * 0.07),
      radius: r * 0.33,
    }));
  for (const b of limbs)
    branches.push({
      ...p,
      objectId: item.id,
      y: base + b.rise * scale,
      dx: (frame.c * b.dx + frame.s * b.dz) * scale,
      dz: (frame.s * b.dx - frame.c * b.dz) * scale,
      dy: b.dy * scale,
      radius: b.radius * (t ? r / t.radius : 1),
    });
}

// The 3D editor only needs one editable set of local meshes. Keep all routes
// for shared tees and neighboring pins, skipping other holes' geometry.
export function playCourse(atlas, changes = published[atlas.course].changes, editorHole = null) {
  const { routes, real } = atlas;
  const items = editedItems(atlas, changes);
  const terrain = terrainModel(atlas, items);
  const paths = routes.map((route) => routeFor(route, items));
  const map = paths.map(({ tee, basket, line, local, pin }) => ({
    id: local.id,
    tee: { x: tee.x, y: tee.y },
    basket: { x: basket.x, y: basket.y },
    line: Array.from({ length: 33 }, (_, i) => local.world(line((pin.z * i) / 32), (pin.z * i) / 32)),
  }));
  const obstacles = Array.from(items.values()).filter(
    (a) => a.species !== 'background' && ['rock', 'tree', 'brush'].includes(a.kind)
  );
  const editedBelts = Object.keys(changes).filter((id) => changes[id]?.species === 'background');
  // The renderer keeps this north-up forest for the entire round. Local physics
  // uses the same trunks and branches, restricted to the active corridor.
  const forest = real && !editorHole ? { trees: [], branches: [], stones: [], brush: [] } : null;
  const sectors = new Map();
  if (real)
    for (const a of obstacles) {
      const u = Math.floor(a.x / 48),
        v = Math.floor(a.y / 48);
      const cell = u + v * 100;
      if (!sectors.has(cell)) sectors.set(cell, { x: 48 * u + 24, y: 48 * v + 24, items: [] });
      sectors.get(cell).items.push(a);
      if (!forest) continue;
      const p = { x: a.x, z: -a.y },
        y = terrain.elevation(a.x, a.y) + (a.offset ?? 0);
      if (a.kind === 'tree') plant(a, p, y, { c: 1, s: 0 }, forest.trees, forest.branches);
      else
        forest[a.kind === 'rock' ? 'stones' : 'brush'].push({
          ...p,
          y: y - (a.kind === 'rock' ? 0.1 : 0),
          r: a.r,
        });
    }
  return routes.flatMap(({ h: base, id }, index) => {
    if (editorHole && editorHole !== id) return [];
    const { pin, local, delta, line, moved, tee } = paths[index];
    const h = {
      ...base,
      trees: [],
      branches: [],
      stones: [],
      brush: [],
      slabs: [],
      courseMap: map,
      frame: local,
    };
    if (moved) {
      Object.assign(h, pin, { route: line, layoutZ: pin.z });
      h.line = Array.from({ length: 33 }, (_, i) => line((pin.z * i) / 32));
      h.length = Math.round(
        map[index].line.slice(1).reduce((sum, p, i) => sum + relative(p, map[index].line[i]), 0)
      );
    }
    const { c, s } = local;
    const east = (x, z) => tee.x + c * x + s * z,
      south = (x, z) => tee.y + s * x - c * z;
    h.bedrock = (x, z) => terrain.rock(east(x, z), south(x, z));
    if (real) {
      const height = terrain.elevation(tee.x, tee.y);
      h.worldForest = forest;
      h.originHeight = height;
      h.height = (x, z) => terrain.elevation(east(x, z), south(x, z)) - height;
      const f = base.frame;
      neighbourhood(h, { map: f.map, x: f.x - 2 * delta.x, z: f.z - 2 * delta.z }, f.heading);
      // Keep the visual tree belts separate from playable obstacles. A moved
      // tree can enter a view where the original was outside the scene.
      const backdrop = [];
      for (const t of h.district.backdrop) {
        const objectId = atlas.belts.get(t.index);
        if (objectId && !(objectId in changes)) backdrop.push({ ...t, objectId, radius: 0.21 });
      }
      for (const objectId of editedBelts) {
        const a = items.get(objectId);
        const { x, z } = local.local(a.x, a.y);
        if (Math.abs(x) > 185 || Math.abs(z - h.z / 2) > 200) continue;
        backdrop.push({ x, z, y: h.height(x, z) + (a.offset ?? 0), height: a.height, radius: a.r, objectId });
      }
      h.district.backdrop = backdrop;
      h.elevation = [0, Math.round(h.height(h.x, h.z))];
      if (id === '8B') {
        const ninth = paths[8],
          p = local.local(ninth.tee.x, ninth.tee.y);
        h.nextTee = { ...p, y: h.height(p.x, p.z) + 0.12, yaw: local.angle - ninth.local.angle };
      }
    } else {
      const raw = (x, z) =>
        terrain.sculpt(east(x, z), south(x, z), ground(base, x + delta.x, z + delta.z), id);
      const height = raw(0, 0);
      const leveled =
        moved || Object.values(changes).some((a) => a?.hole === id && ['hill', 'ledge'].includes(a.kind));
      const green = raw(pin.x, pin.z) - height;
      h.editedGround = (x, z) => {
        const relative = raw(x, z) - height;
        if (!leveled) return relative;
        const padBlend = clamp((Math.hypot(x, z) - 2.9) / 2, 0, 1);
        const pinBlend = clamp((Math.hypot(x - pin.x, z - pin.z) - 1.3) / 2, 0, 1);
        return relative * padBlend * pinBlend + green * (1 - pinBlend);
      };
    }
    const nearby = [];
    for (const [i, a] of map.entries()) {
      const target = local.local(a.basket.x, a.basket.y);
      const pad = local.local(a.tee.x, a.tee.y);
      const near = ({ x, z }) => Math.hypot(x, z - clamp(z, 0, h.z)) < 125;
      nearby.push({
        id: a.id,
        target,
        pad,
        showTarget: near(target),
        showPad: near(pad),
        yaw: local.angle - paths[i].local.angle,
      });
    }
    h.markers = nearby;
    const localObjects = [];
    if (real) {
      h.treeCells = new Set();
      for (const [cell, sector] of sectors) {
        const p = local.local(sector.x, sector.y);
        if (p.z >= -64 && p.z < h.z + 75 && Math.abs(p.x - line(p.z)) < 83) {
          h.treeCells.add(cell);
          localObjects.push(...sector.items);
        }
      }
    } else {
      for (const a of obstacles) if (a.hole === id) localObjects.push(a);
    }
    for (const a of localObjects) {
      const p = local.local(a.x, a.y);
      const y = ground(h, p.x, p.z) + (a.offset ?? 0);
      if (a.kind === 'tree') plant(a, p, y, local, h.trees, h.branches);
      else if (a.kind === 'rock') h.stones.push({ ...p, objectId: a.id, y: y - 0.1, r: a.r });
      else h.brush.push({ ...p, objectId: a.id, y, r: a.r });
    }
    h.keyTrees = h.trees.filter((t) => t.gate);
    return h;
  });
}
