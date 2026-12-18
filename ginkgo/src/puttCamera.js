import { Vector3 } from 'three';

const minimumSetback = 5.5;

export function puttView(origin, basket, camera, side, terrain) {
  const forward = basket.clone().sub(origin).setY(0);
  if (forward.lengthSq()) forward.normalize();
  else forward.set(0, 0, -1);
  const right = new Vector3(-forward.z, 0, forward.x);
  const narrow = camera.aspect < 0.85;
  const position = origin.clone()
    .addScaledVector(forward, narrow ? -6.3 : -6.95)
    .addScaledVector(right, side * (narrow ? 0.06 : 1.32));
  position.y = Math.max(origin.y + (narrow ? 2.2 : 1.97), terrain(position.x, -position.z) + 0.65);
  // Aim at the chains independently of the disc's launch pitch.
  const target = basket.clone().add(new Vector3(0, 1.15, 0));
  return { position, target, forward, right };
}

export function followPutt(view, basket, disc, follow, terrain) {
  if (follow <= 0) return view;
  const { forward, right } = view;
  const chase = disc.clone().addScaledVector(forward, -3.48).addScaledVector(right, 0.4);
  const setback = basket.clone().sub(chase).dot(forward);
  // Stop advancing before the basket, even when the disc flies past it.
  if (setback < minimumSetback) chase.addScaledVector(forward, setback - minimumSetback);
  chase.y = disc.y + 1.32;
  const position = view.position.clone().lerp(chase, follow);
  position.y = Math.max(position.y, terrain(position.x, -position.z) + 0.55);
  const ahead = disc.clone().addScaledVector(forward, 1.38);
  ahead.y -= 0.22;
  const target = view.target.clone().lerp(ahead, follow);
  return { position, target };
}
