import React, { useEffect, useRef, useState } from 'react';
import * as T from 'three';
import { center, clamp, ground } from './course';
import { playCourse } from './courseMap';
import { buildScenery, disposeGroup } from './fairway';

// Keep the game's instancing. A single tree may own a trunk, branches and
// hundreds of leaf instances spread over several draw calls.
function registry() {
  const batches = [],
    markers = [],
    owners = new Map();
  const owner = (item) => (Array.isArray(item) ? item.at(-1) : item?.objectId);
  function register(mesh, ids, pickable = true) {
    if (pickable) batches.push(mesh);
    owners.set(mesh, ids);
  }
  return {
    instances(mesh, items) {
      if (typeof owner(items[0]) === 'string') register(mesh, items.map(owner));
    },
    edges(mesh, indices, crowns) {
      register(
        mesh,
        indices.map((i) => owner(crowns[i])),
        false
      );
    },
    marker(mesh, id) {
      mesh.userData.editorId = id;
      markers.push(mesh);
    },
    pick(ray, limit) {
      ray.far = limit;
      const hit = ray.intersectObjects([...markers, ...batches], true)[0];
      if (!hit) return null;
      let node = hit.object;
      let id = owners.get(node)?.[hit.instanceId];
      while (node && !id) {
        id = node.userData.editorId;
        node = node.parent;
      }
      return { id, point: hit.point };
    },
    mover(id) {
      const marker = markers.find((m) => m.userData.editorId === id);
      const start = marker?.position.clone();
      const parts = [];
      for (const [mesh, ids] of owners)
        ids.forEach((key, i) => {
          if (key !== id) return;
          const matrix = new T.Matrix4();
          mesh.getMatrixAt(i, matrix);
          parts.push({ mesh, i, matrix });
        });
      const tmp = new T.Matrix4();
      return (delta) => {
        if (marker) marker.position.copy(start).add(delta);
        for (const { mesh, i, matrix } of parts) {
          tmp.makeTranslation(delta.x, delta.y, delta.z).multiply(matrix);
          mesh.setMatrixAt(i, tmp);
          mesh.instanceMatrix.needsUpdate = true;
          mesh.boundingSphere = null;
        }
      };
    },
  };
}

// Step along the cursor ray and refine the first crossing of the playable
// surface. This avoids testing every triangle of the terrain on mousemove.
function onGround(h, ray) {
  const p = new T.Vector3();
  function above(t) {
    ray.at(t, p);
    return p.y > ground(h, p.x, -p.z);
  }
  for (let t = 0.5; t <= 260; t += 0.5) {
    if (above(t)) continue;
    let lo = t - 0.5,
      hi = t;
    for (let i = 0; i < 11; i++) {
      const mid = (lo + hi) / 2;
      if (above(mid)) lo = mid;
      else hi = mid;
    }
    if (Math.abs(p.x) > 190 || p.z > 190 || -p.z > h.z + 190) return null;
    return p;
  }
  return null;
}

function viewport(host, latest) {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '3D course editor');
  canvas.tabIndex = 0;
  host.append(canvas);
  const camera = new T.PerspectiveCamera(56, 1, 0.05, 950);
  camera.rotation.order = 'YXZ';
  const scene = new T.Scene(),
    ray = new T.Raycaster();
  const ring = new T.Mesh(
    new T.RingGeometry(0.91, 1, 64),
    new T.MeshBasicMaterial({
      color: 0xf4ff7d,
      side: T.DoubleSide,
      depthTest: false,
      transparent: true,
      opacity: 0.95,
    })
  );
  ring.rotation.order = 'YXZ';
  ring.rotation.x = -Math.PI / 2;
  ring.renderOrder = 999;
  let fast = false,
    h,
    scenery,
    objects,
    drag,
    frame,
    last = 0,
    lightPosition;
  const keys = new Set();
  function position(item) {
    const { x, z } = h.frame.local(item.x, item.y);
    return new T.Vector3(x, ground(h, x, z), -z);
  }
  function highlight(item, p) {
    if (!h) return;
    ring.visible = !!item;
    if (item) {
      ring.position.copy(p || position(item));
      ring.position.y += 0.09;
      ring.scale.set(
        Math.max(item.r || 0, item.kind === 'tee' ? 1.6 : 0.75),
        Math.max(item.ry || item.r || 0, item.kind === 'tee' ? 1.6 : 0.75),
        1
      );
      ring.rotation.y = h.frame.angle - (item.angle || 0);
    }
    draw();
  }
  function preset(which) {
    if (!h) return;
    const selected = latest.current.picked;
    const target =
      which === 'selection' && selected
        ? position(selected)
        : which === 'basket'
          ? new T.Vector3(h.x, ground(h, h.x, h.z), -h.z)
          : new T.Vector3();
    const z = Math.min(18, h.z);
    const yaw = Math.atan2(center(h, z), z);
    const back = which === 'tee' ? 3 : which === 'selection' ? Math.max(6, (selected?.r || 1) * 2) : 10;
    camera.position
      .copy(target)
      .add(new T.Vector3(-Math.sin(yaw) * back, which === 'tee' ? 2 : back * 0.72, Math.cos(yaw) * back));
    if (which === 'tee') target.set(center(h, z), ground(h, center(h, z), z) + 1.5, -z);
    else if (which === 'start') target.set(center(h, 6), ground(h, center(h, 6), 6), -6);
    else target.y += 1;
    camera.lookAt(target);
    draw();
  }
  function draw() {
    if (!frame && h) frame = requestAnimationFrame(render);
  }
  function render(now) {
    frame = 0;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (keys.size && !latest.current.preview) {
      const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
      const motion = new T.Vector3(axis('d', 'a'), axis('e', 'q'), axis('s', 'w'));
      motion.applyAxisAngle(new T.Vector3(0, 1, 0), camera.rotation.y);
      camera.position.addScaledVector(motion.normalize(), dt * (fast ? 30 : 10));
      draw();
    }
    const p = camera.position;
    p.x = clamp(p.x, -175, 175);
    p.z = clamp(p.z, -h.z - 100, 100);
    p.y = clamp(p.y, ground(h, p.x, -p.z) + 0.6, 165);
    if (!lightPosition || p.distanceTo(lightPosition) > 42) {
      scenery.updateSun(camera.getWorldDirection(new T.Vector3()).add(p));
      renderer.shadowMap.needsUpdate = true;
      lightPosition = p.clone();
    }
    scenery.sky.position.copy(p);
    renderer.render(scene, camera);
  }
  const resize = new ResizeObserver(() => {
    const { clientWidth: w, clientHeight: y } = host;
    if (!w || !y) return;
    renderer.setSize(w, y, false);
    camera.aspect = w / y;
    camera.updateProjectionMatrix();
    draw();
  });
  resize.observe(host);
  function point(e) {
    const b = canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    ray.setFromCamera(
      { x: (2 * (e.clientX - b.left)) / b.width - 1, y: 1 - (2 * (e.clientY - b.top)) / b.height },
      camera
    );
    return onGround(h, ray.ray);
  }
  function pick(p) {
    const hit = objects.pick(ray, p ? camera.position.distanceTo(p) + 0.18 : 220);
    if (hit) return hit;
    if (!p) return;
    const world = h.frame.world(p.x, -p.z);
    for (const item of latest.current.items.values()) {
      if (!['ledge', 'hill'].includes(item.kind) || (!h.height && item.hole !== h.frame.id)) continue;
      const dx = world.x - item.x,
        dy = world.y - item.y,
        c = Math.cos(item.angle),
        s = Math.sin(item.angle);
      if (((c * dx + s * dy) / item.r) ** 2 + ((s * dx - c * dy) / item.ry) ** 2 <= 1)
        return { id: item.id, point: p };
    }
  }
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (!h || drag) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(e.pointerId);
    const { tool, select, items } = latest.current;
    const p = point(e);
    drag = {
      x: e.clientX,
      y: e.clientY,
      button: e.button,
      pan: e.shiftKey || e.button === 1 || (tool === 'pan' && e.button === 0),
      p,
    };
    if (drag.pan || e.button !== 0 || tool !== 'select') return;
    const hit = pick(p);
    const item = items.get(hit?.id);
    select(item?.id || null);
    if (!item) return;
    const origin = position(item);
    Object.assign(drag, { item, origin, grab: hit.point, move: objects.mover(item.id) });
  };
  canvas.onpointermove = (e) => {
    if (!h) return;
    const { tool, defaults } = latest.current;
    if (!drag && !defaults[tool]) return;
    const p = point(e);
    if (!drag) {
      if (defaults[tool]) highlight(p && defaults[tool], p);
      return;
    }
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 3) return;
    drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    if (drag.item) {
      // Preserve the point grabbed on the trunk, even well above the soil.
      const offset = drag.grab.y - drag.origin.y;
      const shifted = ray.ray.clone();
      shifted.origin.y -= offset;
      // The canopy may be above the camera. In that case preserve grab
      // depth instead of intersecting terrain from underneath.
      const q =
        offset >= camera.position.y - ground(h, camera.position.x, -camera.position.z)
          ? ray.ray.at(camera.position.distanceTo(drag.grab), new T.Vector3())
          : onGround(h, shifted);
      if (!q) return;
      q.x += drag.origin.x - drag.grab.x;
      q.z += drag.origin.z - drag.grab.z;
      q.y = ground(h, q.x, -q.z);
      drag.move(q.clone().sub(drag.origin));
      drag.dest = h.frame.world(q.x, -q.z);
      highlight(drag.item, q);
    } else if (drag.pan) {
      const speed =
        (2 *
          Math.max(5, camera.position.y - ground(h, camera.position.x, -camera.position.z)) *
          Math.tan((camera.fov * Math.PI) / 360)) /
        canvas.clientHeight;
      camera.position.add(
        new T.Vector3(-dx, 0, -dy)
          .applyAxisAngle(new T.Vector3(0, 1, 0), camera.rotation.y)
          .multiplyScalar(speed)
      );
    } else {
      camera.rotation.y -= dx * 0.005;
      camera.rotation.x = clamp(camera.rotation.x - dy * 0.005, -1.55, 1.48);
    }
    draw();
  };
  function finish(cancel) {
    const d = drag;
    drag = null;
    if (!d) return;
    const { tool, defaults, picked, place, changeItem } = latest.current;
    if (d.item) {
      if (!cancel && d.dest && changeItem(d.item, d.dest)) return;
      d.move(new T.Vector3());
    } else if (!cancel && !d.pan && !d.moved && !d.button && defaults[tool] && d.p) {
      place(h.frame.world(d.p.x, -d.p.z));
    }
    highlight(picked);
  }
  canvas.onpointerleave = () => {
    if (!drag) highlight(latest.current.picked);
  };
  canvas.onpointerup = () => finish(false);
  canvas.onpointercancel = () => finish(true);
  canvas.onwheel = (e) => {
    e.preventDefault();
    if (!h) return;
    const p = point(e);
    const speed = p ? clamp(p.distanceTo(camera.position) * 0.15, 0.5, 12) : 3;
    camera.position.addScaledVector(ray.ray.direction, -clamp(e.deltaY / 100, -2, 2) * speed);
    draw();
  };
  const events = new AbortController();
  const listen = (name, fn) => window.addEventListener(name, fn, { signal: events.signal });
  listen('keydown', (e) => {
    if (
      latest.current.preview ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.matches('input,select,textarea')
    )
      return;
    if (e.key === 'Escape') finish(true);
    const key = e.key.toLowerCase();
    fast = e.shiftKey;
    if (['w', 'a', 's', 'd', 'q', 'e'].includes(key)) {
      keys.add(key);
      draw();
    }
  });
  listen('keyup', (e) => {
    fast = e.shiftKey;
    keys.delete(e.key.toLowerCase());
  });
  listen('blur', () => {
    keys.clear();
    finish(true);
  });
  function clear() {
    scene.remove(ring);
    scenery?.light.shadow.dispose();
    disposeGroup(scene);
  }
  return {
    preset,
    highlight,
    refresh() {
      const { atlas, changes, active, picked } = latest.current;
      const old = h;
      drag = null;
      clear();
      [h] = playCourse(atlas, changes, active);
      objects = registry();
      scenery = buildScenery(scene, camera, renderer, h, {}, null, null, objects);
      scene.add(ring);
      lightPosition = null;
      if (old?.frame.id !== active) preset(picked ? 'selection' : 'start');
      else {
        const world = old.frame.world(camera.position.x, -camera.position.z);
        const next = position(world);
        next.y += camera.position.y - ground(old, camera.position.x, -camera.position.z);
        camera.position.copy(next);
      }
      highlight(picked);
    },
    dispose() {
      events.abort();
      resize.disconnect();
      cancelAnimationFrame(frame);
      clear();
      ring.geometry.dispose();
      ring.material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

export default function Editor3D(props) {
  const host = useRef(),
    api = useRef(),
    latest = useRef(props);
  const [status, setStatus] = useState('Loading scenery…');
  latest.current = props;
  const { active, changes, picked, tool, focusId } = props;
  useEffect(() => {
    try {
      api.current = viewport(host.current, latest);
    } catch {
      setStatus('3D needs WebGL. Switch to Map to continue.');
    }
    return () => api.current?.dispose();
  }, []);
  useEffect(() => {
    if (!api.current) return;
    setStatus('Updating scenery…');
    const timer = setTimeout(() => {
      try {
        api.current.refresh();
        setStatus('');
      } catch (error) {
        console.error(error);
        setStatus('Could not load this view. Switch to Map or try another hole.');
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [active, changes]);
  useEffect(() => {
    api.current?.highlight(picked);
  }, [picked, tool]);
  useEffect(() => {
    api.current?.preset('start');
  }, [focusId]);
  return (
    <>
      <div className="ce-world" ref={host} />
      {status && <span className="ce-loading">{status}</span>}
      <div className="ce-zoom">
        {picked && <button onClick={() => api.current?.preset('selection')}>Selection</button>}
        <button onClick={() => api.current?.preset('tee')}>Tee view</button>
        <button onClick={() => api.current?.preset('basket')}>Basket view</button>
      </div>
      <div className="ce-scale">
        Drag to look · Shift-drag to pan · Scroll to zoom · WASD to fly · Q / E down and up
      </div>
    </>
  );
}
