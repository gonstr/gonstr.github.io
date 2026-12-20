import * as T from 'three';
import { localPlayers, portraits as renderPortraits } from '../src/localGolfers';
import { stage } from '../src/pairMoments';
import { choices, roster } from './round';
const point = (...a) => new T.Vector3(...a);
const { smoothstep } = T.MathUtils;
const up = point(0, 1, 0);

export function players(scene, group, h) {
  const { team, floor, select, idle } = localPlayers(scene, group, h, roster);
  let event, started, base;
  function begin(next) {
    event = next;
    started = performance.now();
    if (next.kind === 'clubhouse') {
      const [x, z] = h.district.local(410, 304.5);
      base = floor(x, -z);
    } else base = stage(h, next.lie);
  }
  function draw(now, camera, target) {
    const t = (now - started) / 1000;
    const { kind, hero, other } = event;
    const end = kind === 'clubhouse';
    const heading = end ? Math.atan2(base.x - h.district.fields[0].x, base.z + h.district.fields[0].z) : 0;
    const at = (x, y, z = 0) => point(x, y, z).applyAxisAngle(up, heading).add(base);
    target.copy(at(end ? -0.72 : 0, 1.14));
    camera.position.copy(at(end ? -0.36 : 0.12, 1.52, end ? 4.1 : 3.2));
    if (end) {
      team.forEach((actor, i) => {
        const x = (i - 1) * 0.9;
        const pos = at(x, 0, i === 1 ? -0.38 : 0.1);
        actor.walk(floor(pos.x, pos.z), heading + Math.PI - x * 0.98, 0, 0, 0, 0, t + i);
        const talking = Math.floor(t / 2.7) % 3 === i;
        const head = actor.root.getObjectByName('head');
        head.rotation.x += 0.09 * Math.sin(t * (talking ? 8 : 3) + i);
        head.rotation.y += 0.23 * Math.sin(t * 1.4 + i);
        if (talking)
          actor.reach(
            1,
            at(x - 0.18, 1.17 + 0.12 * Math.sin(t * 5), 0.39),
            0.74 * Math.sin((Math.PI * (t % 2.7)) / 2.7),
          );
      });
      return false;
    }
    if (kind === 'excuse') {
      const david = team[0];
      team.forEach((actor, i) => (actor.root.visible = i === 0));
      david.walk(base, Math.PI - 0.25, 0, 0, 0, 0, t);
      const shrug = smoothstep(t, 0, 0.45) - smoothstep(t, 1.35, 1.95);
      for (const side of [-1, 1]) david.reach(side, at(-side * 0.73, 1.34, 0.2), shrug);
      david.root.getObjectByName('head').rotation.z += 0.19 * shrug;
      camera.position.copy(at(-0.28, 1.55, 2.45));
      return t > 2.15;
    }
    const hug = kind === 'hug';
    const pulse = smoothstep(t, 0, 0.7) - smoothstep(t, 1.35, 2.05);
    const actors = [team[hero], team[other]];
    team.forEach((a) => (a.root.visible = actors.includes(a)));
    actors.forEach((actor, i) => {
      const side = i ? 1 : -1;
      const p = at(side * (0.59 - (hug ? 0.39 : 0.12) * pulse), 0, hug ? 0.09 * side * pulse : 0);
      actor.walk(
        floor(p.x, p.z),
        (side * Math.PI) / 2,
        pulse * 3.14,
        hug ? Math.sin(pulse * Math.PI) : 0,
        0,
        0,
        t,
      );
      if (hug)
        for (const arm of [-1, 1])
          actor.reach(arm, at(-side * 0.32, 1.27 + side * 0.1, -side * arm * 0.21), pulse);
      else actor.reach(-side, at(0, 1.71, 0.18), pulse);
    });
    return t > 2.1;
  }
  return { select, idle, begin, draw };
}

export const portraits = () => renderPortraits(choices);
