import { rectangle, touches, mapRadius, clickTarget } from './editorSelection';
import ObjectLibrary from './ObjectLibrary';
import Editor3D from './Editor3D';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { makeAtlas, editedItems, playCourse, published, terrainModel } from './courseMap';
import { overview, paintMap, relief } from './editorMap';
import { validCourseFile } from './courseFile';
import { Round } from './DiscGolfGame';
import { golfers } from './localRound';
import { clamp, ground } from './course';
import terrainUrl from './taby.bin';
import './CourseEditor.css';

const shortcuts = { o: 'objects', s: 'select', e: 'hill', m: 'move' };
const tools = {
  camera: 'Camera',
  select: 'Select',
  move: 'Move',
  tree: 'Tree',
  brush: 'Bush',
  rock: 'Boulder',
  ledge: 'Outcrop',
  hill: 'Elevation',
};
const labels = { ...tools, tee: 'Tee pad', basket: 'Basket' };
const round = (x) => Math.round(x * 100) / 100;
const anchor = (item) => ['basket', 'tee'].includes(item?.kind);
const keyFor = (id) => 'course.editor.v1.' + id;
function outsideLane({ pin, h }) {
  return pin.z < 12 || Math.abs(pin.x) > 150 || (h.map && pin.z > 340);
}

function nearestHole(paths, point) {
  let best,
    distance = Infinity;
  for (const route of paths) {
    const { x, z } = route.local.local(point.x, point.y);
    const along = clamp(z, 0, route.pin.z);
    const d = Math.hypot(x - route.line(along), z - along);
    if (d < distance) {
      best = route.id;
      distance = d;
    }
  }
  return best;
}

function snapshot(item) {
  const patch = {};
  for (const k of ['kind', 'hole', 'x', 'y', 'r', 'ry', 'height', 'species', 'angle', 'offset']) {
    if (item[k] !== undefined) patch[k] = item[k];
  }
  return patch;
}
function readDraft(course) {
  try {
    const draft = JSON.parse(localStorage.getItem(keyFor(course)));
    if (validCourseFile(draft, course)) return draft.changes;
  } catch {}
  return published[course].changes;
}
function Range({ label, field, min, max, value, onChange, step = 0.1 }) {
  return (
    <label className="ce-range">
      {label}
      <b>{round(value)} m</b>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange({ [field]: Number(e.target.value) })}
      />
    </label>
  );
}
export default function CourseEditor() {
  const [course, setCourse] = useState('taby'),
    [grid, setGrid] = useState(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    document.title = 'Course editor';
    const abort = new AbortController();
    fetch(terrainUrl, { signal: abort.signal })
      .then((r) => r.arrayBuffer())
      .then((b) => {
        if (b.byteLength !== 1400000) throw Error();
        setGrid(new Uint16Array(b));
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, []);
  if (!grid && course === 'taby')
    return (
      <main className="ce-load">{failed ? 'Terrain unavailable. Reload to retry.' : 'Opening Täby…'}</main>
    );
  return <Workspace key={course} {...{ course, grid, setCourse }} />;
}

function Workspace({ course, grid, setCourse }) {
  const atlas = useMemo(() => makeAtlas(course, grid), [course, grid]);
  const bg = useMemo(() => relief(atlas), [atlas]);
  const [changes, setChanges] = useState(() => readDraft(course));
  const [saved, setSaved] = useState(published[course]);
  const [message, setMessage] = useState('');
  const [active, setActive] = useState('1'),
    [selected, setSelected] = useState(() => new Set()),
    [box, setBox] = useState(null),
    [library, setLibrary] = useState(false),
    [tool, setTool] = useState('camera');
  const [species, setSpecies] = useState(atlas.real ? 'pine' : 'oak');
  const [preview, setPreview] = useState(null);
  const [three, setThree] = useState(false);
  const [focusId, setFocusId] = useState(0);
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const [size, setSize] = useState(0),
    [cursor, setCursor] = useState(null);
  const canvas = useRef(),
    drag = useRef(null),
    lastClick = useRef(null),
    undo = useRef([]),
    redo = useRef([]),
    fileInput = useRef();
  const items = useMemo(() => editedItems(atlas, changes), [atlas, changes]);
  const paths = useMemo(() => overview(atlas, items), [atlas, items]);
  const path = paths.find((p) => p.id === active);
  const selection = selected.values().next().value;
  const picked = items.get(selection);
  const multiple = selected.size > 1;
  function select(id) {
    setSelected(new Set(id ? [id] : []));
    if (!id && tool === 'move') setTool('camera');
  }
  function selectMany(ids) {
    const found = ids.filter((id) => items.has(id));
    setSelected(new Set(found));
    if (found.length && !three) {
      const first = items.get(found[0]);
      if (!(active === '8A' && first.id === 'tee:8B'))
        setActive(atlas.real && !anchor(first) ? nearestHole(paths, first) : first.hole);
    }
    setTool('camera');
    setBox(null);
  }
  const terrain = useMemo(() => terrainModel(atlas, items), [atlas, items]);
  const dirty = JSON.stringify(saved.changes) !== JSON.stringify(changes);
  const file = { version: 1, course, changes };
  const [defaults, setDefaults] = useState({
    tree: { r: 0.24, height: atlas.real ? 15 : 9 },
    brush: { r: 0.85 },
    rock: { r: 1 },
    ledge: { r: 6, ry: 4, height: 1.5, angle: 0 },
    hill: { r: 10, ry: 10, height: 1, angle: 0 },
  });

  useEffect(() => {
    try {
      if (!dirty) localStorage.removeItem(keyFor(course));
      else localStorage.setItem(keyFor(course), JSON.stringify({ version: 1, course, changes }));
    } catch {
      setMessage('Browser storage full. Save to the project or export a backup.');
    }
  }, [changes, course, dirty]);
  function commit(next, merge = false) {
    if (!validCourseFile({ version: 1, course, changes: next }, course)) {
      setMessage('Keep objects inside the course area and within the size limits.');
      return;
    }
    if (!merge) undo.current = [...undo.current.slice(-79), changes];
    redo.current = [];
    setChanges(next);
    setMessage('');
    return true;
  }
  function history(back) {
    const [from, to] = back ? [undo, redo] : [redo, undo];
    if (!from.current.length) return;
    to.current.push(changes);
    setChanges(from.current.pop());
    select(null);
    setMessage('');
  }
  function remove() {
    const next = { ...changes };
    let count = 0;
    for (const id of selected) {
      if (anchor(items.get(id))) continue;
      if (atlas.items.has(id)) next[id] = null;
      else delete next[id];
      count++;
    }
    if (count && commit(next)) select(null);
  }
  function moveItems(item, dest) {
    if (!multiple || !selected.has(item.id)) return changeItem(item, dest);
    const next = { ...changes };
    for (const id of selected) {
      const other = items.get(id);
      next[id] = snapshot({
        ...other,
        x: round(other.x + dest.x - item.x),
        y: round(other.y + dest.y - item.y),
      });
    }
    if (overview(atlas, editedItems(atlas, next)).some(outsideLane)) {
      setMessage('Move the selection closer to its fairway.');
      return false;
    }
    return commit(next);
  }
  function liftGroup(amount) {
    const next = { ...changes };
    for (const id of selected) {
      const item = items.get(id);
      if (anchor(item)) continue;
      const field = ['hill', 'ledge'].includes(item.kind) ? 'height' : 'offset';
      next[id] = snapshot({ ...item, [field]: round((item[field] ?? 0) + amount) });
    }
    commit(next);
  }
  function changeItem(item, patch, merge = false) {
    const edit = snapshot({ ...item, ...patch });
    if (patch.x !== undefined) edit.x = round(edit.x);
    if (patch.y !== undefined) edit.y = round(edit.y);
    if (anchor(item)) {
      const updated = overview(atlas, editedItems(atlas, { ...changes, [item.id]: edit }));
      if (updated.some(outsideLane)) {
        setMessage('Keep the basket at least 12 m ahead of the tee and within the fairway area.');
        return;
      }
    }
    if (edit.kind === 'hill') edit.ry = edit.r;
    return commit({ ...changes, [item.id]: edit }, merge);
  }
  function focus(p) {
    const { width, height } = canvas.current.getBoundingClientRect();
    const list = p ? [p] : paths;
    const points = list.flatMap((a) =>
      Array.from({ length: 33 }, (_, i) => a.local.world(a.line((a.pin.z * i) / 32), (a.pin.z * i) / 32))
    );
    const xs = points.map((a) => a.x),
      ys = points.map((a) => a.y),
      min = Math.min,
      max = Math.max;
    const dx = max(...xs) - min(...xs),
      dy = max(...ys) - min(...ys);
    setView({
      x: min(...xs) + dx / 2,
      y: min(...ys) + dy / 2,
      zoom: Math.max(0.1, Math.min((width - 42) / (dx + 35), (height - 96) / (dy + 35))),
    });
    if (p) setActive(p.id);
    setLibrary(false);
    setFocusId((n) => n + 1);
    select(null);
    setTool('camera');
  }
  const initial = useRef(true);
  useLayoutEffect(() => {
    const obs = new ResizeObserver(() => setSize((v) => v + 1));
    obs.observe(canvas.current);
    return () => obs.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (initial.current) {
      focus();
      initial.current = false;
    }
  });
  useLayoutEffect(() => {
    if (!three)
      paintMap(canvas.current, atlas, items, paths, bg, view, active, selected, drag.current?.ghost);
  }, [atlas, items, paths, bg, view, active, selected, size, preview, three]);
  function point(e) {
    const b = canvas.current.getBoundingClientRect();
    return {
      x: view.x + (e.clientX - b.left - b.width / 2) / view.zoom,
      y: view.y + (e.clientY - b.top - b.height / 2) / view.zoom,
    };
  }
  function zoom(factor, p = view) {
    const k = clamp(view.zoom * factor, 0.1, 64);
    setView({
      x: p.x + ((view.x - p.x) * view.zoom) / k,
      y: p.y + ((view.y - p.y) * view.zoom) / k,
      zoom: k,
    });
  }
  function place(p) {
    const hole = three ? active : nearestHole(paths, p);
    const id = tool + ':' + hole + ':' + crypto.randomUUID();
    const patch = { kind: tool, hole, x: round(p.x), y: round(p.y), ...defaults[tool] };
    if (tool === 'tree') patch.species = species;
    if (!atlas.real) setActive(hole);
    if (commit({ ...changes, [id]: patch })) select(id);
  }
  function switchView(enabled) {
    setLibrary(false);
    setTool('camera');
    setThree(enabled);
  }
  function activate(next) {
    if (next === 'move' && !picked) return;
    setLibrary(next === 'objects' && !library);
    setTool(next === 'objects' || next === tool ? 'camera' : next);
    if (next === 'hill') select(null);
  }
  function down(e) {
    if (e.button !== 0 && e.button !== 1) return;
    canvas.current.focus({ preventScroll: true });
    canvas.current.setPointerCapture(e.pointerId);
    const p = point(e);
    const start = { x: e.clientX, y: e.clientY, view };
    if (e.button === 1 || e.shiftKey || tool === 'camera') {
      drag.current = start;
      return;
    }
    if (defaults[tool]) {
      place(p);
      return;
    }
    if (tool === 'select') {
      drag.current = { ...start, box: true, p };
      return;
    }
    drag.current = { ...start, item: picked };
  }
  function clickMap(p, x, y) {
    const hits = [];
    for (const a of items.values()) {
      const dist = Math.hypot(p.x - a.x, p.y - a.y) * view.zoom;
      const radius = anchor(a) ? 14 : Math.max(7, mapRadius(a, view.zoom) * view.zoom);
      if (dist <= radius) hits.push({ id: a.id, rank: dist + (anchor(a) ? -12 : 0) });
    }
    hits.sort((a, b) => a.rank - b.rank);
    const clickId = clickTarget(
      hits.map((a) => a.id),
      selected,
      lastClick.current,
      x,
      y
    );
    lastClick.current = { x, y };
    selectMany(clickId ? [clickId] : []);
  }
  function move(e) {
    const d = drag.current;
    if (!d) {
      setCursor(point(e));
      return;
    }
    const dx = (e.clientX - d.x) / view.zoom,
      dy = (e.clientY - d.y) / view.zoom;
    if (d.box) {
      if (!d.end && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
      const b = canvas.current.getBoundingClientRect();
      d.end = point(e);
      setBox(rectangle(d.x - b.left, d.y - b.top, e.clientX - b.left, e.clientY - b.top));
      return;
    }
    if (!d.item) {
      setView({ ...d.view, x: d.view.x - dx, y: d.view.y - dy });
      return;
    }
    if (!d.ghost && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 3) return;
    d.ghost = { ...d.item, x: round(d.item.x + dx), y: round(d.item.y + dy) };
    paintMap(canvas.current, atlas, items, paths, bg, view, active, selected, d.ghost);
  }
  function finish(cancel = false) {
    const d = drag.current;
    drag.current = null;
    setBox(null);
    if (!cancel && d?.box && !d.end) clickMap(d.p, d.x, d.y);
    else {
      lastClick.current = null;
      if (!cancel && d?.ghost) moveItems(d.item, d.ghost);
      if (d?.item) setTool('camera');
      if (!cancel && d?.box && d.end) {
        const area = rectangle(d.p.x, d.p.y, d.end.x, d.end.y);
        selectMany([...items.values()].filter((a) => touches(a, area, view.zoom)).map((a) => a.id));
      }
    }
    setSize((v) => v + 1);
  }
  useEffect(() => {
    function keys(e) {
      if (preview || e.target.matches('textarea,input:not([type=range]),[contenteditable=true]')) return;
      const key = e.key.toLowerCase();
      if (!e.ctrlKey && !e.metaKey && !e.altKey && shortcuts[key]) {
        e.preventDefault();
        if (!e.repeat) {
          e.target.blur?.();
          activate(shortcuts[key]);
        }
        return;
      }
      if (e.target.matches('select,input') && e.key !== 'Escape') return;
      if (!three && !e.ctrlKey && !e.metaKey && !e.altKey && ['a', 'd'].includes(key)) {
        e.preventDefault();
        setView((v) => ({ ...v, x: v.x + ((key === 'a' ? -1 : 1) * (e.shiftKey ? 90 : 30)) / v.zoom }));
        return;
      }
      if ((e.ctrlKey || e.metaKey) && key === 'z') {
        e.preventDefault();
        history(!e.shiftKey);
      }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        remove();
      }
      if (e.key === 'Escape') {
        if (library) {
          setLibrary(false);
          return;
        }
        finish(true);
        if (tool === 'camera') select(null);
        setTool('camera');
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  async function save() {
    if (!validCourseFile(file, course)) {
      setMessage('Check the edited positions and sizes before saving.');
      return;
    }
    try {
      const r = await fetch('/__course/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ file, previous: saved }),
      });
      if (r.status === 409) {
        setMessage('The project changed in another tab. Export your edits before reloading.');
        return;
      }
      if (!r.ok || !(await r.json()).saved) throw Error();
      setSaved(file);
      setMessage('Saved to src/courseEdits/' + course + '.json');
    } catch {
      setMessage('Could not save. Export a backup and check the local development server.');
    }
  }
  function backup() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = course + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function restore(e) {
    const upload = e.target.files[0];
    e.target.value = '';
    if (!upload) return;
    try {
      const data = JSON.parse(await upload.text());
      if (!validCourseFile(data, course)) throw Error();
      const restored = editedItems(atlas, data.changes);
      if (overview(atlas, restored).some(outsideLane)) throw Error();
      commit(data.changes);
      select(null);
    } catch {
      setMessage('Pick a valid backup for this course.');
    }
  }
  const inspecting = tool === 'camera' || tool === 'move';
  const value = inspecting ? (multiple ? null : picked) : defaults[tool];
  const kind = inspecting ? picked?.kind : tool;
  const adjust = (patch) => {
    if (inspecting) changeItem(picked, patch);
    else setDefaults({ ...defaults, [tool]: { ...value, ...patch } });
  };
  const dist = Array.from({ length: 64 }, (_, i) =>
    Math.hypot(path.pin.z / 64, path.line((path.pin.z * (i + 1)) / 64) - path.line((path.pin.z * i) / 64))
  ).reduce((a, b) => a + b);
  const elevation = (p) => {
    if (atlas.real) return terrain.elevation(p.x, p.y);
    const t = path.frame.local(p.x, p.y);
    return terrain.sculpt(p.x, p.y, ground(path.h, t.x, t.z), active);
  };
  const rise = Math.round(elevation(path.basket) - elevation(path.tee));
  const scale = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((n) => view.zoom * n >= 54) || 500;
  return (
    <main className="ce">
      <header>
        <strong>Course editor</strong>
        <small>LOCAL</small>
        <select aria-label="Course" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="taby">Täby Disc Golf</option>
          <option value="homeward">Homeward</option>
        </select>
        <div className="ce-views" aria-label="Editor view">
          <button aria-pressed={!three} onClick={() => switchView(false)}>
            Map
          </button>
          <button aria-pressed={three} onClick={() => switchView(true)}>
            3D
          </button>
        </div>
        <div className="ce-actions">
          <button disabled={!undo.current.length} onClick={() => history(true)}>
            Undo
          </button>
          <button disabled={!redo.current.length} onClick={() => history(false)}>
            Redo
          </button>
          <button className="ce-save" disabled={!dirty} onClick={save}>
            Save to project
          </button>
        </div>
      </header>
      <div className="ce-stage">
        <canvas
          style={three ? { visibility: 'hidden' } : undefined}
          ref={canvas}
          aria-label="Course map"
          tabIndex={-1}
          data-tool={tool}
          onWheel={(e) => zoom(Math.exp(-e.deltaY * 0.002), point(e))}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={() => finish()}
          onPointerCancel={() => finish(true)}
        />
        {three && (
          <Editor3D
            {...{
              atlas,
              active,
              changes,
              items,
              setTool,
              picked,
              tool,
              defaults,
              selected,
              terrain,
              selectMany,
              setBox,
              moveItems,
              place,
              focusId,
              preview,
            }}
          />
        )}
        {box && <div className="ce-marquee" style={box} />}
        <div className="ce-tools">
          <button
            aria-pressed={tool === 'camera' && !library}
            aria-keyshortcuts="Escape"
            onClick={() => activate('camera')}
          >
            Camera <kbd>Esc</kbd>
          </button>
          {Object.entries(shortcuts).map(([key, mode]) =>
            mode === 'move' && !picked ? null : (
              <button
                key={key}
                className={mode === 'objects' ? 'ce-library-button' : undefined}
                aria-keyshortcuts={key.toUpperCase()}
                aria-expanded={mode === 'objects' ? library : undefined}
                aria-pressed={
                  mode === 'objects' ? library || (!!defaults[tool] && tool !== 'hill') : tool === mode
                }
                onClick={() => activate(mode)}
              >
                {mode === 'objects' ? '＋ Objects' : tools[mode]} <kbd>{key.toUpperCase()}</kbd>
              </button>
            )
          )}
        </div>
        {library && (
          <ObjectLibrary
            real={atlas.real}
            close={() => setLibrary(false)}
            choose={({ kind, species: type, values }) => {
              if (type) setSpecies(type);
              setDefaults({ ...defaults, [kind]: values });
              setTool(kind);
              select(null);
              setLibrary(false);
            }}
          />
        )}
        {!three && (
          <>
            <div className="ce-zoom">
              <button onClick={() => zoom(1.5)} aria-label="Zoom in">
                +
              </button>
              <button onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">
                −
              </button>
              <button onClick={() => focus()}>Full course</button>
            </div>
            <div className="ce-scale">
              <span style={{ width: scale * view.zoom }}>{scale} m</span>
              {cursor && (
                <span>
                  {(elevation(cursor) - (atlas.real ? 0 : elevation(path.tee))).toFixed(1)} m{' '}
                  {atlas.real ? 'elevation' : 'relative to tee'}
                </span>
              )}
              {atlas.real && (
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                  © OpenStreetMap contributors
                </a>
              )}
            </div>
          </>
        )}
      </div>
      <aside>
        <div className="ce-step">
          <button
            aria-label="Previous hole"
            onClick={() => focus(paths[(paths.indexOf(path) + paths.length - 1) % paths.length])}
          >
            ‹
          </button>
          <select
            aria-label="Hole"
            value={active}
            onChange={(e) => focus(paths.find((p) => p.id === e.target.value))}
          >
            {paths.map((p) => (
              <option key={p.id} value={p.id}>
                Hole {p.id} · {p.h.label || p.h.name}
              </option>
            ))}
          </select>
          <button
            aria-label="Next hole"
            onClick={() => focus(paths[(paths.indexOf(path) + 1) % paths.length])}
          >
            ›
          </button>
        </div>
        <div className="ce-stats">
          Par {path.h.par} · {Math.round(dist)} m · {rise > 0 ? '+' : ''}
          {rise} m elevation
        </div>
        <div className="ce-row">
          <button onClick={() => focus(path)}>Focus hole</button>
          <button className="ce-play" onClick={() => setPreview(playCourse(atlas, changes))}>
            ▶ Test hole
          </button>
        </div>
        <section>
          <h2>
            {tool === 'select' ? 'Select' : multiple ? selected.size + ' selected' : labels[kind] || 'Camera'}
          </h2>
          {picked && inspecting && (
            <p>
              {tool === 'move'
                ? 'Drag to move the selection. Release to return to the camera.'
                : 'Press M to move the selection.'}
            </p>
          )}
          {multiple && inspecting && (
            <>
              <p>Choose one object below to edit it separately.</p>
              <select aria-label="Edit one object" value="" onChange={(e) => select(e.target.value)}>
                <option value="" disabled>
                  Edit one object…
                </option>
                {[...selected].map((id) => {
                  const a = items.get(id);
                  return (
                    <option key={id} value={id}>
                      {a.species || labels[a.kind]} · {a.x.toFixed(1)}, {a.y.toFixed(1)}
                    </option>
                  );
                })}
              </select>
              <div className="ce-row ce-group">
                <button onClick={() => liftGroup(-0.25)}>↓ 25 cm</button>
                <button onClick={() => liftGroup(0.25)}>↑ 25 cm</button>
                <button className="ce-remove" onClick={remove}>
                  Delete
                </button>
              </div>
              <p>Height and delete skip tees and baskets.</p>
            </>
          )}
          {tool === 'select' && (
            <p>Click an object or drag a box across it. Release to return to the camera.</p>
          )}
          {tool === 'camera' && !picked && (
            <p>
              {three ? 'Drag to look around. Shift-drag to pan.' : 'Drag to pan. Scroll to zoom.'} Press S to
              select or O to open the object library.
            </p>
          )}
          {defaults[tool] && (
            <p>
              {tool === 'hill'
                ? 'Choose a positive height to raise terrain or a negative height to lower it. Click to place a smooth mound or hollow.'
                : 'Click to place copies. Press Esc to inspect the last one or M to move it.'}
            </p>
          )}
          {kind === 'tree' && tool === 'tree' && atlas.real && (
            <select aria-label="Species" value={species} onChange={(e) => setSpecies(e.target.value)}>
              <option value="pine">Pine</option>
              <option value="spruce">Spruce</option>
              <option value="birch">Birch</option>
            </select>
          )}
          {picked && !multiple && inspecting && (
            <p>
              {picked.species === 'background' ? 'Background tree' : picked.species || labels[kind]} ·{' '}
              {picked.x.toFixed(1)}, {picked.y.toFixed(1)} m
              {picked.species === 'background' && (
                <>
                  <br />
                  Scenery only. Discs pass through this tree.
                </>
              )}
              <br />
              Press S and click again to cycle through overlapping objects.
            </p>
          )}
          {value?.r && (
            <Range
              label={kind === 'tree' ? 'Trunk radius' : 'Radius'}
              field="r"
              value={value.r}
              min={kind === 'tree' ? 0.05 : kind === 'hill' ? 2 : 0.2}
              max={kind === 'tree' ? 1.5 : kind === 'rock' || kind === 'brush' ? 10 : 40}
              step={kind === 'tree' ? 0.01 : 0.1}
              onChange={adjust}
            />
          )}
          {value && ['tree', 'rock', 'brush'].includes(kind) && (
            <>
              <Range
                label="Ground offset"
                field="offset"
                min={-12}
                max={12}
                step={0.05}
                value={value.offset ?? 0}
                onChange={adjust}
              />
              <div className="ce-row">
                <button
                  disabled={value.offset <= -12}
                  onClick={() => adjust({ offset: Math.max(-12, round((value.offset ?? 0) - 0.1)) })}
                >
                  ↓ 10 cm
                </button>
                <button onClick={() => adjust({ offset: 0 })}>Ground</button>
                <button
                  disabled={value.offset >= 12}
                  onClick={() => adjust({ offset: Math.min(12, round((value.offset ?? 0) + 0.1)) })}
                >
                  ↑ 10 cm
                </button>
              </div>
            </>
          )}
          {value && kind === 'ledge' && (
            <Range label="Depth radius" field="ry" min={1} max={40} value={value.ry} onChange={adjust} />
          )}
          {value?.height !== undefined && (
            <Range
              label={kind === 'ledge' ? 'Height above ground' : 'Height'}
              field="height"
              min={kind === 'tree' ? 3 : -12}
              max={kind === 'tree' ? 30 : 12}
              value={value.height}
              onChange={adjust}
            />
          )}
          {picked && !multiple && inspecting && (
            <div className="ce-row">
              {changes[selection] && atlas.items.has(selection) && (
                <button
                  onClick={() => {
                    const next = { ...changes };
                    delete next[selection];
                    if (anchor(picked) && overview(atlas, editedItems(atlas, next)).some(outsideLane)) {
                      setMessage('Move the other end of this hole before resetting this position.');
                      return;
                    }
                    commit(next);
                  }}
                >
                  Reset object
                </button>
              )}
              {!anchor(picked) && (
                <button className="ce-remove" onClick={remove}>
                  Delete
                </button>
              )}
            </div>
          )}
        </section>
        <div className="ce-key">
          <span>▣ Tee</span>
          <span>● Basket</span>
          <span>● Tree</span>
        </div>
        <section className="ce-files">
          <b>
            {dirty ? 'Local draft' : 'Project version'} · {Object.keys(changes).length}{' '}
            {Object.keys(changes).length === 1 ? 'edit' : 'edits'}
          </b>
          <p role="status">
            {message || 'Drafts stay in this browser. Save to project to include edits in the next build.'}
          </p>
          <div className="ce-row">
            <button onClick={backup}>Export</button>
            <button onClick={() => fileInput.current.click()}>Import</button>
            <button
              disabled={!dirty}
              onClick={() => {
                commit(saved.changes);
                select(null);
              }}
            >
              Revert
            </button>
          </div>
          <input hidden ref={fileInput} type="file" accept=".json" onChange={restore} />
        </section>
      </aside>
      {preview && (
        <>
          <Round
            previewHoles={preview}
            saved={{ mode: atlas.real ? 'taby' : 'free', hole: path.h.n ?? path.h.id, golfer: golfers[2] }}
            bests={{}}
            onMenu={() => setPreview(null)}
          />
          <button className="ce-exit" onClick={() => setPreview(null)}>
            ← Back to editor
          </button>
        </>
      )}
    </main>
  );
}
