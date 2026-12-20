import { mapRadius } from './editorSelection';
import { ground, width } from './course';
import { gridHeight } from './taby';
import district from './erikslund.json';
import { routeFor } from './courseMap';

export function overview(atlas, items) {
  return atlas.routes.map((route) => ({ ...route, ...routeFor(route, items) }));
}

const palette = { background: '#44713c', pine: '#215345', birch: '#93b856', spruce: '#2a6956', oak: '#56843e', brush: '#749647' };
export function relief(atlas) {
  const layer = document.createElement('canvas');
  if (!atlas.real) {
    layer.width = 840;
    layer.height = 1220;
    const ctx = layer.getContext('2d');
    const image = ctx.createImageData(layer.width, layer.height);
    for (const { h, frame } of atlas.routes) {
      for (let z = -40; z < h.z + 40; z++)
        for (let x = -130; x < 130; x++) {
          const { x: u, y: v } = frame.world(x, z);
          const i = (u + v * layer.width) * 4;
          const elevation = ground(h, x, z);
          const dx = ground(h, x + 1, z) - elevation;
          const dy = ground(h, x, z - 1) - elevation;
          const shade = Math.max(-60, Math.min(60, 65 * (dx + dy)));
          image.data[i] = 145 + shade;
          image.data[i + 1] = 171 + shade;
          image.data[i + 2] = 122 + shade;
          image.data[i + 3] = 255 * Math.min(1, (130 - Math.abs(x)) / 25, (z + 40) / 25, (h.z + 40 - z) / 25);
        }
    }
    ctx.putImageData(image, 0, 0);
    return layer;
  }
  layer.width = 1000;
  layer.height = 700;
  const ctx = layer.getContext('2d'),
    image = ctx.createImageData(1000, 700);
  for (let y = 0; y < 700; y++)
    for (let x = 0; x < 1000; x++) {
      const i = (x + y * 1000) * 4,
        a = gridHeight(atlas.grid, x, y);
      const b = gridHeight(atlas.grid, x + 1, y),
        c = gridHeight(atlas.grid, x, y + 1);
      const contour = Math.floor(a / 2) !== Math.floor(b / 2) || Math.floor(a / 2) !== Math.floor(c / 2);
      const light = Math.max(-65, Math.min(55, 60 * (b + c - 2 * a))) - (contour ? 13 : 0);
      image.data[i] = 145 + light;
      image.data[i + 1] = 171 + light;
      image.data[i + 2] = 122 + light;
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  ctx.transform(0.71324, -0.03274, 0.03267, 0.7132, 53.24, 80.29);
  for (const [kind, ...coords] of district.paths) {
    ctx.beginPath();
    for (let i = 0; i < coords.length; i += 2) ctx.lineTo(coords[i], coords[i + 1]);
    ctx.strokeStyle = kind === 'residential' ? '#aeb4a4' : '#ddd5ab';
    ctx.lineWidth = kind === 'residential' ? 8 : 2.4;
    ctx.stroke();
  }
  for (const [, x, y, w, d, angle] of district.buildings) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.fillStyle = '#797f74';
    ctx.fillRect(-w / 2, -d / 2, w, d);
    ctx.restore();
  }
  return layer;
}

export function paintMap(canvas, atlas, items, paths, bg, view, active, selection, ghost) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  const ratio = Math.min(2, window.devicePixelRatio);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d'),
    k = view.zoom;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.fillStyle = '#8da479';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(w / 2 - view.x * k, h / 2 - view.y * k);
  ctx.scale(k, k);
  const visible = (p, r = 10) =>
    Math.abs(p.x - view.x) < w / (2 * k) + r && Math.abs(p.y - view.y) < h / (2 * k) + r;
  if (bg) ctx.drawImage(bg, 0, 0);
  const circle = (x, y, r, color, border, weight = 1) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (color) {
      ctx.fillStyle = color;
      ctx.fill();
    }
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = weight / k;
      ctx.stroke();
    }
  };
  const text = (label, x, y, size = 11) => {
    ctx.font = 'bold ' + size / k + 'px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(label, x, y);
  };
  for (const p of paths) {
    const selected = p.id === active;
    ctx.beginPath();
    for (let side of [-1, 1])
      for (let i = 0; i <= 48; i++) {
        const z = (p.pin.z * (side === 1 ? 48 - i : i)) / 48;
        const v = p.local.world(p.line(z) + side * width(p.h, z), z);
        ctx.lineTo(v.x, v.y);
      }
    ctx.closePath();
    ctx.fillStyle = selected ? '#d9eb8aca' : '#c8dd8b95';
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) {
      const z = (p.pin.z * i) / 48,
        v = p.local.world(p.line(z), z);
      ctx.lineTo(v.x, v.y);
    }
    ctx.setLineDash([4 / k, 4 / k]);
    ctx.lineWidth = (selected ? 2 : 1.2) / k;
    ctx.strokeStyle = selected ? '#445a21' : '#56704c';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const draw = (a) => {
    if (!visible(a, Math.max(a.r || 0, a.ry || 0, 12))) return;
    if (a.kind === 'ledge' || a.kind === 'hill') {
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.angle || 0);
      ctx.scale(a.r, a.ry);
      const rock = a.kind === 'ledge';
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, rock ? '#7e8077' : a.height > 0 ? '#ffe99b' : '#50789c');
      g.addColorStop(1, rock ? '#a9aa9a99' : '#ffffff00');
      circle(0, 0, 1, g);
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(a.x, a.y, a.r, a.ry, a.angle || 0, 0, Math.PI * 2);
      ctx.strokeStyle = rock ? '#696f62' : '#fffff6aa';
      ctx.lineWidth = 1 / k;
      ctx.stroke();
      if (a.height && k * a.r > 20) text((a.height > 0 ? '+' : '') + a.height + ' m', a.x, a.y);
    } else if (a.kind === 'rock') {
      circle(a.x, a.y, Math.max(1.5 / k, a.r), '#a8aaa1', '#555f59');
    } else if (a.kind === 'tree' || a.kind === 'brush') {
      circle(a.x, a.y, mapRadius(a, k), palette[a.species || a.kind] + 'cf');
      if (k > 3) circle(a.x, a.y, Math.max(1.3 / k, a.r), '#162f26');
    } else {
      const tee = a.kind === 'tee',
        selected = a.hole === active || (tee && active === '8A' && a.hole === '8B');
      const size = selected ? 12 : 9;
      const color = tee ? '#102f26' : '#e4662e';
      if (tee) {
        ctx.fillStyle = color;
        ctx.strokeStyle = '#fff9e4';
        ctx.lineWidth = 1.7 / k;
        ctx.fillRect(a.x - size / k, a.y - size / k, (size * 2) / k, (size * 2) / k);
        ctx.strokeRect(a.x - size / k, a.y - size / k, (size * 2) / k, (size * 2) / k);
      } else circle(a.x, a.y, size / k, color, '#fff9e4', 1.7);
      text(a.hole, a.x, a.y, selected ? 11 : 9);
    }
  };
  for (const kind of ['ledge', 'hill', 'brush', 'tree', 'rock', 'basket', 'tee']) {
    for (const a of items.values()) if (a.kind === kind && !(ghost && selection.has(a.id))) draw(a);
  }
  const start = ghost && items.get(ghost.id);
  for (const id of selection) {
    const a = items.get(id);
    const chosen = ghost ? { ...a, x: a.x + ghost.x - start.x, y: a.y + ghost.y - start.y } : a;
    if (ghost) draw(chosen);
    circle(chosen.x, chosen.y, Math.max(16 / k, chosen.r || 0), '#ffffea24', '#fff', 2);
    circle(chosen.x, chosen.y, Math.max(16 / k, chosen.r || 0) + 2 / k, null, '#142e26', 1.5);
  }
}
