// Rectangle coordinates are in CSS pixels. Normalize either drag direction.
export function rectangle(x, y, endX, endY) {
  return {
    left: Math.min(x, endX),
    top: Math.min(y, endY),
    width: Math.abs(endX - x),
    height: Math.abs(endY - y),
  };
}

export function mapRadius(item, zoom) {
  if (item.kind === 'tree') return Math.max(0.8 / zoom, Math.min(item.height * 0.13, item.r * 5.5));
  if (item.kind === 'rock') return Math.max(1.5 / zoom, item.r);
  return item.r ?? 11 / zoom;
}

// Test the map symbol against the rectangle, including the edges of rotated outcrops.
export function touches(item, box, zoom) {
  const x = box.left - item.x,
    y = box.top - item.y;
  const w = box.width,
    h = box.height;
  if (item.kind === 'tee') {
    const r = 11 / zoom;
    return x <= r && x + w >= -r && y <= r && y + h >= -r;
  }
  const r = mapRadius(item, zoom),
    ry = item.ry || r;
  if (x > Math.max(r, ry) || y > Math.max(r, ry) || x + w < -Math.max(r, ry) || y + h < -Math.max(r, ry))
    return false;
  if (x <= 0 && y <= 0 && x + w >= 0 && y + h >= 0) return true;
  const c = Math.cos(item.angle || 0),
    s = Math.sin(item.angle || 0);
  // Transform each edge to unit-circle space and find its nearest point.
  function edge(a, b, dx, dy) {
    const u = (a * c + b * s) / r,
      v = (b * c - a * s) / ry;
    const du = (dx * c + dy * s) / r,
      dv = (dy * c - dx * s) / ry;
    const t = Math.max(0, Math.min(1, -(u * du + v * dv) / (du * du + dv * dv || 1)));
    return (u + du * t) ** 2 + (v + dv * t) ** 2 <= 1;
  }
  return edge(x, y, w, 0) || edge(x, y + h, w, 0) || edge(x, y, 0, h) || edge(x + w, y, 0, h);
}

// Re-arm Select at the same spot to reach an object behind the first one.
export function clickTarget(ids, selected, previous, x, y) {
  if (previous && selected.size === 1 && Math.hypot(x - previous.x, y - previous.y) <= 4) {
    const index = ids.findIndex((id) => selected.has(id));
    if (index >= 0) return ids[(index + 1) % ids.length];
  }
  return ids[0];
}
