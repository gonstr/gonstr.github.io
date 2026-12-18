import { PerspectiveCamera, Vector3 } from 'three';
import { followPutt, puttView } from './puttCamera';

test.each([[1440, 900], [390, 844], [844, 390]])('putt framing at %i x %i', (w, h) => {
  const camera = new PerspectiveCamera(w / h < 0.85 ? 64 : 48, w / h, 0.05, 920);
  camera.setViewOffset(w, h, 0, h * (h < 570 ? 0.11 : 0.013), w, h);
  const origin = new Vector3();
  for (const distance of [0.25, 2, 8, 18]) {
    for (const side of [-1, 1]) {
      const basket = new Vector3(0, 0, -distance);
      const { position, target } = puttView(origin, basket, camera, side, () => 0);
      expect(position.z).toBeGreaterThan(0);
      expect(Math.sign(position.x)).toBe(side);
      expect(Math.abs(position.x)).toBeLessThan(position.z * 0.2);
      expect(position.distanceTo(basket)).toBeGreaterThan(5.5);
      expect(position.y).toBeLessThan(2.3);
      camera.position.copy(position);
      camera.lookAt(target);
      camera.updateMatrixWorld();
      for (const point of [origin, basket]) {
        for (const y of [0, 2]) {
          const screen = point.clone().setY(y).project(camera);
          expect(Math.abs(screen.x)).toBeLessThan(0.9);
          expect(Math.abs(screen.y)).toBeLessThan(0.9);
        }
      }
    }
  }
});

test.each([0.25, 2, 8, 18])('camera follows a %s m putt without crowding the basket', (distance) => {
  const camera = new PerspectiveCamera(48, 16 / 9, 0.05, 920);
  const origin = new Vector3();
  const basket = new Vector3(0, 0, -distance);
  const terrain = () => 0;
  const view = puttView(origin, basket, camera, 1, terrain);
  const disc = new Vector3(0, 1.36, 0);
  expect(followPutt(view, basket, disc, 0, terrain)).toBe(view);
  for (const fraction of [0.1, 0.5, 1, 1.2]) {
    disc.set(0, 1.36 + Math.sin(fraction * Math.PI), -distance * fraction);
    const { position, target } = followPutt(view, basket, disc, Math.min(1, fraction), terrain);
    expect(position.clone().setY(0).distanceTo(basket)).toBeGreaterThanOrEqual(5.499);
    expect(position.z - basket.z).toBeGreaterThanOrEqual(5.5);
    expect(position.z).toBeLessThan(view.position.z);
    if (fraction >= 1) expect(position.x).toBeCloseTo(0.4);
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    const screen = disc.clone().project(camera);
    expect(Math.abs(screen.x)).toBeLessThan(0.85);
    expect(Math.abs(screen.y)).toBeLessThan(0.85);
  }
});
