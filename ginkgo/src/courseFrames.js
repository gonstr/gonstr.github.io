// World coordinates are metres east and south in the elevation raster. Gameplay
// still uses local metres right and forward, with every active tee at (0, 0).
export function frameFor(h) {
  const id = h.n || String(h.id + 1);
  let angle = 0,
    x,
    y;
  if (h.map) {
    const [a, b, c, d] = h.map;
    angle = Math.atan2(c - a, b - d) - 0.04585 - Math.atan2(h.x, h.z);
    x = 53.24 + (0.71324 * (a + c)) / 2 + (0.03267 * (b + d)) / 2;
    y = 80.29 - (0.03274 * (a + c)) / 2 + (0.7132 * (b + d)) / 2;
    x -= (Math.cos(angle) * h.x + Math.sin(angle) * h.z) / 2;
    y -= (Math.sin(angle) * h.x - Math.cos(angle) * h.z) / 2;
  } else {
    // Homeward was authored as nine independent valleys, with no GPS anchors.
    x = 150 + (h.id % 3) * 270;
    y = [340, 680, 1160][Math.floor(h.id / 3)];
  }
  return frameAt(id, angle, { x, y });
}

export function frameAt(id, angle, origin) {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  return {
    id,
    angle,
    origin,
    c,
    s,
    world: (x, z) => ({ x: origin.x + c * x + s * z, y: origin.y + s * x - c * z }),
    local: (x, y) => ({
      x: c * (x - origin.x) + s * (y - origin.y),
      z: s * (x - origin.x) - c * (y - origin.y),
    }),
  };
}

export function courseTargets(holes, edits) {
  return holes.map((h) => {
    const frame = frameFor(h);
    if (!edits.changes['tee:' + frame.id] && !edits.changes['basket:' + frame.id])
      return { x: h.x, z: h.z, par: h.par };
    const start = edits.changes['tee:' + frame.id] || frame.origin;
    const end = edits.changes['basket:' + frame.id] || frame.world(h.x, h.z);
    return { ...frameAt(frame.id, frame.angle, start).local(end.x, end.y), par: h.par };
  });
}
