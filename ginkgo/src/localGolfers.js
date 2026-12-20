import * as T from 'three';
import { createGolfer } from './golfer';
import { ground, lineUp } from './course';
const point = (...a) => new T.Vector3(...a);
const up = point(0, 1, 0);

export function localPlayers(scene, group, h, roster) {
  const team = roster.map((r) => createGolfer(scene, group, r.model));
  const floor = (x, z) => point(x, ground(h, x, -z), z);
  let current,
    places = [],
    last;
  function select(id, lie) {
    current = id;
    if (last === lie) return team[id];
    last = lie;
    const angle = (-lineUp(h, lie) * Math.PI) / 180;
    places = [-1, 1, 1.7].slice(0, team.length - 1).map((side) => {
      for (let k = 0; ; k++) {
        const v = point(side * (1.85 + k * 0.13), 0, 0.65 + (k % 3) * 0.45).applyAxisAngle(up, angle);
        const spot = floor(lie.x + v.x, -lie.z + v.z);
        if (
          k === 8 ||
          ![...h.trees, ...(h.stones || [])].some(
            (t) => Math.hypot(t.x - spot.x, t.z + spot.z) < (t.radius || t.r) + 0.46,
          )
        )
          return spot;
      }
    });
    return team[id];
  }
  function idle(t) {
    let j = 0;
    team.forEach((actor, i) => {
      actor.root.visible = true;
      if (i === current) return;
      const p = places[j++];
      actor.walk(p, Math.atan2(p.x - h.x, p.z + h.z), 0, 0, 0, 0, t + i);
    });
  }
  return { team, floor, select, idle };
}

// Render the same rigs for the picker without shipping external portraits.
export function portraits(roster) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(440, 340);
  const camera = new T.OrthographicCamera(-0.56, 0.56, 0.43, -0.43, 0.01, 8);
  camera.position.set(0, 1.49, 3);
  const angles = { practice: 0.45, maxi: -0.88, partner: -0.41, player: 0.32, kevin: 0.18, paul: -0.3 };
  const images = roster.map((r) => {
    const scene = new T.Scene();
    const key = new T.DirectionalLight(0xffebce, 2.1);
    key.position.set(-3, 5, 4);
    scene.add(key, new T.HemisphereLight(0xfff9ec, 0xbecce1, 1.65));
    const model = createGolfer(
      scene,
      (p, x = 0, y = 0, z = 0) => {
        const g = new T.Group();
        p.add(g);
        g.position.set(x, y, z);
        return g;
      },
      r.model,
    );
    model.walk(point(), Math.PI + (angles[r.model] ?? 0), 0, 0, 0, 0, 0);
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL();
  });
  renderer.dispose();
  renderer.forceContextLoss();
  return images;
}
