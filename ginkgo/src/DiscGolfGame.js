import React, { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  aimPutt,
  chargePower,
  perfectBonus,
  bag,
  holes,
  simulate,
  center,
  width,
  ground,
  distance,
  stance,
  tee,
  putting,
  clamp,
} from './course';
import { matches, progress, saveKey, loadCompleted, teeDisc } from './challenges';
import { loadBest, recordBest } from './freePlay';
import { loadPhysics } from './physics';
import { woodsAudio } from './woodsAudio';
import { createFairway } from './fairway';
import './DiscGolfGame.css';

const icons = {
  music:
    'M9 17V5l12-2v12 M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0 M21 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
  musicOff: 'M3 3l18 18 M9 17v-6 M9 5l12-2v12 M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0 M14 15q0 2.5 3.5 2.5',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',
  close: 'M6 6l12 12M6 18L18 6',
  eye: 'M2 12Q12 -2 22 12Q12 26 2 12 M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17m6-14v17',
  bag: 'M4 20V9a8 8 0 0116 0v11a2 2 0 01-2 2H6a2 2 0 01-2-2zM8 20v-7h8v7M9 7h6',
};
function Icon({ name }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={icons[name]} />
    </svg>
  );
}

function MapView({ hole, shot, show, lie, previous, aim }) {
  const fairway = useMemo(() => {
    const left = [],
      right = [];
    for (let i = 0; i <= 80; i++) {
      const z = (i * hole.z) / 80;
      const x = center(hole, z);
      const radius = width(hole, z);
      left.push([x - radius, -z]);
      right.push([x + radius, -z]);
    }
    const green = width(hole, hole.z);
    const pad = width(hole, 0);
    return [
      'M',
      ...left,
      'A',
      green,
      green,
      0,
      0,
      1,
      right.pop(),
      'L',
      ...right.reverse(),
      'A',
      pad,
      pad,
      0,
      0,
      1,
      left[0],
      'Z',
    ].join(' ');
  }, [hole]);
  const mid = (Math.max(...hole.line) + Math.min(...hole.line)) / 2;
  const span = hole.z + 58;
  const trace = (path) =>
    path.points
      .filter((_, i) => i % 3 === 0)
      .map((p) => p.x + ',' + -p.z)
      .join(' ');
  const mx = clamp(lie.x, mid - span * 0.32, mid + span * 0.32),
    mz = clamp(lie.z, -18, hole.z + 18);
  const heights = useMemo(
    () =>
      Array.from({ length: 65 }, (_, i) => {
        const z = (hole.z * i) / 64;
        return ground(hole, center(hole, z), z);
      }),
    [hole],
  );
  const top = Math.max(...heights);
  const scale = 26 / Math.max(18, top - Math.min(...heights));
  const profileY = (y) => 6 + (top - y) * scale;
  const progress = clamp(lie.z / hole.z, 0, 1);
  const profile = heights.map((y, i) => 10 + (110 * i) / 64 + ',' + profileY(y)).join(' ');
  const rise = Math.round(heights.at(-1) - ground(hole, lie.x, lie.z));
  return (
    <div className="course-map">
      <svg
        viewBox={[mid - span * 0.36, -hole.z - 29, span * 0.72, span].join(' ')}
        aria-label="Overhead view of the fairway"
      >
        <path
          d={fairway}
          stroke="#4b734c"
          strokeWidth="14"
          strokeLinejoin="round"
          fill="#99b462"
          paintOrder="stroke"
        />
        {previous && <polyline points={trace(previous)} fill="none" stroke="#ffad50" strokeWidth="3" />}
        {show && (
          <polyline points={trace(shot)} fill="none" stroke="white" strokeWidth="2.7" strokeDasharray="4 3" />
        )}
        <circle cx={hole.x} cy={-hole.z} r="6" fill="#ffda52" stroke="#203d31" strokeWidth="2" />
        <path
          transform={'translate(' + mx + ' ' + -mz + ') rotate(' + aim + ')'}
          d="M0 -11 L7 7 0 4 -7 7Z"
          fill="white"
          stroke="#14332d"
          strokeWidth="2"
        />
      </svg>
      <svg viewBox="0 0 130 52" aria-label={`Fairway profile. Basket elevation difference ${rise} metres`}>
        <polygon points={`10,36 ${profile} 120,36`} fill="#99b462" opacity=".22" />
        <polyline points={profile} stroke="#c1da83" strokeWidth="1.6" fill="none" />
        <circle cx="120" cy={profileY(heights.at(-1))} r="3" fill="#ffda52" />
        <circle
          cx={10 + 110 * progress}
          cy={profileY(ground(hole, center(hole, hole.z * progress), hole.z * progress))}
          r="3"
          fill="white"
        />
        <text x="65" y="47" textAnchor="middle" fill="white" fontSize="11">
          {rise > 0 ? '↑' : rise < 0 ? '↓' : '–'} {Math.abs(rise)} m
        </text>
      </svg>
    </div>
  );
}
function PuttMeter({ horizontal, reading }) {
  const needle = useRef(null);
  const vertical = horizontal !== null;
  useLayoutEffect(() => {
    const start = performance.now();
    let frame;
    function tick(now) {
      // Lock the last rendered position, even when a frame takes longer than usual.
      const value = -Math.cos((Math.max(0, now - start) * Math.PI) / 1350);
      reading.current = value;
      needle.current.style.left = 50 + value * 50 + '%';
      frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => {
      cancelAnimationFrame(frame);
      reading.current = null;
    };
  }, [vertical, reading]);

  return (
    <div className="putt-meter" aria-hidden="true">
      {vertical && (
        <div className="putt-track locked">
          <i style={{ left: 50 + horizontal * 50 + '%' }} />
        </div>
      )}
      <div className={vertical ? 'putt-track vertical' : 'putt-track'}>
        <i ref={needle} />
      </div>
    </div>
  );
}

const freshHole = () => ({ history: [], throws: 0 });
const fresh = () => holes.map(freshHole);
function signed(n) {
  return n > 0 ? '+' + n : String(n);
}
export default function DiscGolfGame({ onClose }) {
  const host = useRef(),
    pin = useRef(),
    engine = useRef(),
    audio = useRef();
  const charge = useRef(null),
    pointer = useRef(null),
    leanTimer = useRef(),
    timer = useRef();
  const reading = useRef(null);
  const [horizontal, setHorizontal] = useState(null);
  const [ending, setEnding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState('');
  const [showMap, setShowMap] = useState(true);
  const [landed, setLanded] = useState(null);
  const [completed, setCompleted] = useState(loadCompleted);
  const [unsaved, setUnsaved] = useState(false);
  const [number, setNumber] = useState(() => Math.min(completed, holes.length - 1));
  const [freePlay, setFreePlay] = useState(false);
  const [bests, setBests] = useState(() => holes.map((h) => loadBest(h.name)));
  const [bestUnsaved, setBestUnsaved] = useState(false);
  const paused = useRef(null);
  const [round, setRound] = useState(fresh);
  const [settings, setSettings] = useState(() => ({ ...stance(holes[number], tee), disc: teeDisc(number) }));
  // Remember each hole's bag selection separately from the automatic putter.
  const selections = useRef({ [number]: settings.disc });
  const [phase, setPhase] = useState('ready');
  const [preview, setPreview] = useState(true);
  const [music, setMusic] = useState(true);
  const [sound, setSound] = useState(true);
  const [error, setError] = useState(false);
  const hole = holes[number];
  const { history, throws } = round[number];
  const last = history.at(-1);
  const lie = last?.end || tee;
  const { steps, count, passed, over, limit } = useMemo(
    () => progress(number, history, freePlay),
    [number, history, freePlay],
  );
  const done = over;
  const finished = freePlay ? done : passed;
  const best = bests[number];
  useEffect(() => {
    if (!freePlay || !done) return;
    const record = recordBest(hole.name, throws, best);
    setBestUnsaved(record.unsaved);
    if (record.best !== best) {
      setBests((scores) => scores.map((score, i) => (i === number ? record.best : score)));
    }
  }, [freePlay, done, hole.name, number, throws, best]);
  const step = steps[count];
  // Show credit at impact, while the landing notice is still on screen.
  const earned = phase === 'landing' && matches(step, landed);
  const checked = count + Number(earned);
  useEffect(() => {
    if (earned) audio.current?.play('challenge');
  }, [earned]);
  const lastMiss = useMemo(() => last && step?.feedback?.(last), [step, last]);
  useEffect(() => {
    if (passed && number === completed) setCompleted(number + 1);
  }, [passed, number, completed]);
  useEffect(() => {
    if (!completed) return;
    try {
      // Replace legacy throw counts without rolling back progress from another tab.
      if (completed >= loadCompleted()) localStorage.setItem(saveKey, String(completed));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }, [completed]);
  const ready = loaded && phase === 'ready' && !done && !error && !panel;
  const putt = putting(hole, lie);
  const shot = useMemo(() => simulate(hole, settings, lie), [hole, lie, settings]);
  const { lean, power, style, disc, aim, pitch } = settings;
  const angle = style === 'RHBH' ? lean : -lean;
  const update = (patch) => setSettings((s) => ({ ...s, ...patch }));
  useEffect(() => {
    loadPhysics()
      .then(() => setLoaded(true))
      .catch(() => setError(true));
  }, []);
  function fx(event) {
    if (!window.AudioContext) return;
    audio.current ||= woodsAudio();
    audio.current.resume();
    if (event) audio.current.play(event);
    return audio.current;
  }
  function toggle(which) {
    setHorizontal(null);
    clearPress();
    const next = panel === which ? '' : which;
    if (which === 'bag') fx(next ? 'open' : 'close');
    setPanel(next);
  }
  function changeStyle() {
    if (!putt) update({ style: style === 'RHBH' ? 'RHFH' : 'RHBH' });
  }
  useEffect(() => {
    if (!loaded) return;
    try {
      engine.current = createFairway(
        host.current,
        pin.current,
        hole,
        (result) => {
          if (number === holes.length - 1 && result.result === 'Chains!') setEnding(true);
          setLanded(result);
          setPhase('landing');
          timer.current = setTimeout(
            () => {
              // Unlimited rounds only need the last flight for the lie and map.
              setRound((r) =>
                r.map((entry, i) =>
                  i === number
                    ? {
                        throws: entry.throws + 1,
                        history: freePlay ? [result] : [...entry.history, result],
                      }
                    : entry,
                ),
              );
              setSettings((s) => stance(hole, result.end, s));
              setPhase('ready');
            },
            result.result === 'Chains!' ? 750 : 1100,
          );
        },
        () => setEnding(false),
      );
    } catch (e) {
      console.error(e);
      setError(true);
    }
    return () => {
      engine.current?.dispose();
      engine.current = null;
      clearTimeout(timer.current);
    };
  }, [hole, number, loaded, freePlay]);
  useEffect(() => {
    if (done && last?.result === 'Chains!') {
      engine.current?.showBasket(last);
    } else if (phase === 'ready' || phase === 'charge') {
      engine.current?.configure(settings, shot, preview && !done, lie);
      engine.current?.charging(phase === 'charge' ? power / 100 : 0);
    }
  }, [phase, settings, preview, shot, lie, power, done, last, loaded]);
  function clearPress() {
    clearTimeout(pointer.current?.timer);
    pointer.current = null;
  }
  function cancel() {
    setHorizontal(null);
    clearPress();
    clearInterval(leanTimer.current);
    if (charge.current) {
      cancelAnimationFrame(charge.current.frame);
      charge.current = null;
      setPhase('ready');
      update({ power: stance(hole, lie).power });
    }
  }
  function switchMode() {
    cancel();
    const resume = paused.current;
    paused.current = { number, round, settings, selections: selections.current };
    const start = number === holes.length - 1 && passed ? 0 : number;
    const next = resume?.number ?? start;
    const initial = resume?.settings ?? { ...stance(holes[next], tee), disc: selections.current[number] };
    selections.current = resume?.selections ?? { [next]: initial.disc };
    setSettings(initial);
    setNumber(next);
    setRound(resume?.round ?? fresh());
    setFreePlay(!freePlay);
    setLanded(null);
  }
  function select(i, reset = false) {
    if (!freePlay && i > completed) return;
    cancel();
    if (reset) setRound(round.map((a, j) => (i === j ? freshHole() : a)));
    const nextLie = reset ? tee : round[i].history.at(-1)?.end || tee;
    const next = stance(holes[i], nextLie);
    const saved = reset && i !== number ? undefined : selections.current[i];
    const current = selections.current[number];
    selections.current[i] = saved ?? (freePlay ? current : teeDisc(i, current));
    if (next.style !== 'PUTT') next.disc = selections.current[i];
    if (phase === 'flight') {
      // Stop the old flight before its finish callback can queue a landing.
      engine.current.configure(next, simulate(holes[i], next, nextLie), preview, nextLie);
    }
    setSettings(next);
    setPanel('');
    setNumber(i);
  }
  function restartHole() {
    clearTimeout(timer.current);
    setLanded(null);
    setPhase('ready');
    select(number, true);
  }
  function begin() {
    if (!ready || charge.current) return;
    fx();
    if (putt) {
      if (reading.current === null) return;
      const value = reading.current;
      reading.current = null;
      if (horizontal === null) {
        setHorizontal(value);
      } else {
        setHorizontal(null);
        launch(aimPutt(hole, lie, horizontal, value));
      }
      return;
    }
    const meter = { start: performance.now() };
    charge.current = meter;
    setPhase('charge');
    const tick = () => {
      if (charge.current !== meter) return;
      const power = chargePower(performance.now() - meter.start);
      if (power === null) {
        cancel();
        return;
      }
      update({ power });
      meter.frame = requestAnimationFrame(tick);
    };
    tick();
  }
  function release() {
    if (!charge.current) return;
    const meter = charge.current;
    // Sample at release so a skipped frame cannot award or miss the bonus.
    const power = chargePower(performance.now() - meter.start);
    if (power === null) {
      cancel();
      return;
    }
    charge.current = null;
    cancelAnimationFrame(meter.frame);
    if (power === 100) fx('perfect');
    launch({ ...settings, power });
  }
  function launch(final) {
    const path = simulate(hole, final, lie);
    setSettings(final);
    engine.current.configure(final, path, false, lie);
    engine.current.launch((event) => audio.current?.play(event));
    setPhase('flight');
  }
  function tilt(step) {
    if (putt) return;
    setSettings((s) => ({ ...s, lean: clamp(s.lean + step, -35, 35) }));
  }
  useEffect(() => {
    function down(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (ending) {
        if (e.key === 'Escape' || e.code === 'Space') {
          e.preventDefault();
          engine.current?.skipEnding();
        }
        return;
      }
      if (!audio.current && e.key !== 'Escape') fx();
      if (loaded && !error && e.code === 'KeyR' && !e.repeat && (!panel || panel === 'challenges')) {
        e.preventDefault();
        restartHole();
        return;
      }
      if (phase === 'ready' && !e.repeat) {
        if (e.code === 'KeyC' && !freePlay) {
          toggle('challenges');
          return;
        }
        if (e.code === 'KeyB' && !done && !putt) {
          toggle('bag');
          return;
        }
        if (e.code === 'KeyH') {
          toggle('course');
          return;
        }
        if (ready && e.code === 'KeyF') {
          changeStyle();
          return;
        }
        if (ready && e.code === 'KeyM') {
          setShowMap((v) => !v);
          return;
        }
      }
      if (panel) {
        if (e.key === 'Escape') toggle(panel);
        return;
      }
      if (e.key === 'Escape') {
        if (horizontal !== null || charge.current || pointer.current) cancel();
        else onClose();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && !pointer.current) begin();
        return;
      }
      if (putt) {
        if (e.code === 'KeyQ') setHorizontal(null);
        return;
      }
      if (!ready && phase !== 'charge') return;
      switch (e.code) {
        case 'KeyA':
          tilt(-1);
          break;
        case 'KeyD':
          tilt(1);
          break;
        case 'KeyS':
          update({ lean: 0 });
          break;
        case 'KeyQ':
          if (ready) setSettings(stance(hole, lie, settings));
          break;
        case 'ArrowLeft':
          update({ aim: aim - 0.5 });
          break;
        case 'ArrowRight':
          update({ aim: aim + 0.5 });
          break;
        case 'ArrowUp':
          update({ pitch: Math.min(32, pitch + 0.5) });
          break;
        case 'ArrowDown':
          update({ pitch: Math.max(-18, pitch - 0.5) });
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    function up(e) {
      if (e.code === 'Space') release();
    }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', cancel);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', cancel);
    };
  });
  useEffect(
    () => () => {
      clearPress();
      cancelAnimationFrame(charge.current?.frame);
      clearInterval(leanTimer.current);
      audio.current?.close();
    },
    [],
  );
  function press(e) {
    if (!ready || ![0, 2].includes(e.button)) return;
    if (putt) {
      if (e.button === 0) begin();
      else cancel();
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    clearPress();
    const press = { x: e.clientX, y: e.clientY, aim, pitch, drag: false };
    pointer.current = press;
    // Give an aiming drag time to start before showing the power meter.
    if (e.pointerType === 'mouse' && e.button === 0) {
      press.timer = setTimeout(begin, 220);
    }
  }
  function move(e) {
    const p = pointer.current;
    if (!p) return;
    const x = e.clientX - p.x,
      y = e.clientY - p.y;
    if (!p.drag && Math.hypot(x, y) < (charge.current ? 14 : 5)) return;
    if (!p.drag) {
      cancel();
      pointer.current = p;
      p.drag = true;
    }
    update({ aim: p.aim + x * 0.18, pitch: clamp(p.pitch - y * 0.1, -18, 32) });
  }
  function leanButton(dir, label) {
    return (
      <button
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          clearInterval(leanTimer.current);
          tilt(dir);
          leanTimer.current = setInterval(() => tilt(dir), 55);
        }}
        onLostPointerCapture={() => clearInterval(leanTimer.current)}
        aria-label={'Lean ' + (dir < 0 ? 'left' : 'right')}
      >
        {label}
      </button>
    );
  }
  const busy = phase !== 'ready';
  const charging = phase === 'charge';
  return (
    <div
      className="flight-game"
      onPointerDownCapture={() => {
        if (!audio.current) fx();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Alpine disc golf"
    >
      <div
        className="fairway"
        ref={host}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={() => {
          if (!pointer.current) return;
          clearPress();
          release();
        }}
        onLostPointerCapture={() => {
          if (pointer.current) cancel();
        }}
        onPointerCancel={cancel}
      />
      <div className="basket-pin" ref={pin} style={{ display: putt ? 'none' : undefined }}>
        {Math.round(distance(lie, hole))} m
      </div>
      {ending ? (
        <button className="skip-ending" onClick={() => engine.current?.skipEnding()}>
          Skip
        </button>
      ) : (
        <>
          <header>
            <button className="hole-label" disabled={busy} onClick={() => toggle('course')} title="Holes · H">
              <strong>{String(number + 1).padStart(2, '0')}</strong>
              <span>
                {hole.name}
                {freePlay && ' · Free Play'}
                <small>
                  Par {hole.par} · {Math.round(distance(lie, hole))} m ·{' '}
                  {done ? (finished ? 'Finished' : 'Retry') : 'Shot ' + (throws + 1)}
                </small>
              </span>
            </button>
            <div className="tools">
              {!done && (
                <button title="Restart hole · R" disabled={!loaded || error} onClick={restartHole}>
                  <kbd>R</kbd> Restart hole
                </button>
              )}
              <button title="Map · M" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>
                <Icon name="map" />
              </button>
              <button
                title="Flight preview"
                disabled={busy}
                aria-pressed={preview}
                onClick={() => setPreview(!preview)}
              >
                <Icon name="eye" />
              </button>
              <button
                title={music ? 'Mute music' : 'Unmute music'}
                aria-label="Music"
                aria-pressed={music}
                onClick={() => {
                  fx()?.setMusic(!music);
                  setMusic(!music);
                }}
              >
                <Icon name={music ? 'music' : 'musicOff'} />
              </button>
              <button
                title={sound ? 'Mute sound effects' : 'Unmute sound effects'}
                aria-label="Sound effects"
                aria-pressed={sound}
                onClick={() => {
                  fx()?.setEffects(!sound);
                  setSound(!sound);
                }}
              >
                <Icon name={sound ? 'sound' : 'mute'} />
              </button>
              <button title="Close game" onClick={onClose}>
                <Icon name="close" />
              </button>
            </div>
          </header>
          {!freePlay && !panel && !done && (
            <button
              className="challenge-list"
              title="Challenge details · C"
              disabled={busy}
              onClick={() => toggle('challenges')}
            >
              <span className="challenge-heading">
                <kbd>C</kbd> Details
                <small>
                  {throws + Number(phase === 'landing')}/{limit} throws
                </small>
              </span>
              <span aria-live="polite">
                {[...steps, { title: 'Finish in the basket' }].map(({ title }, i) => {
                  const complete =
                    i < checked || (i === steps.length && phase === 'landing' && landed.result === 'Chains!');
                  const current = !complete && i === checked;
                  return (
                    <span
                      key={title}
                      className={
                        'challenge-row' +
                        (complete ? ' complete' : '') +
                        (earned && i === count ? ' earned' : '')
                      }
                      aria-current={current ? 'step' : undefined}
                    >
                      <span className="challenge-mark">
                        {complete ? (
                          <svg viewBox="0 0 16 16" aria-label="Completed" role="img">
                            <path d="M3 8l3.4 3.5L13 4.7" pathLength="1" />
                          </svg>
                        ) : (
                          i + 1
                        )}
                      </span>
                      {title}
                    </span>
                  );
                })}
              </span>
              {step && putt && !busy && <small>Restart with R</small>}
            </button>
          )}
          {showMap && !done && (
            <MapView hole={hole} shot={shot} previous={last} lie={lie} aim={aim} show={preview && !done} />
          )}
          {(!loaded || error) && (
            <div className="notice">
              {error ? 'Unable to load the course. Check WebGL 2 support and reload.' : 'Opening the course…'}
            </div>
          )}
          {(ready || charging) && (
            <>
              {putt ? (
                <PuttMeter horizontal={horizontal} reading={reading} />
              ) : (
                <div className="reticle" style={{ transform: 'rotate(' + lean + 'deg)' }} />
              )}
              <footer>
                <div className="hands">
                  <button
                    className="bag-key"
                    title={putt ? 'Automatic putter' : 'Open bag · B'}
                    disabled={busy || putt}
                    onClick={() => toggle('bag')}
                  >
                    <i style={{ background: bag[disc].color }} />
                    <span>
                      {bag[disc].name}
                      <small>{numbers(bag[disc])}</small>
                    </span>
                    {!putt && (
                      <>
                        <Icon name="bag" />
                        <kbd>B</kbd>
                      </>
                    )}
                  </button>
                  <button disabled={busy || putt} onClick={changeStyle}>
                    {putt ? 'Putting' : style === 'RHBH' ? 'Backhand' : 'Forehand'} {!putt && <kbd>F</kbd>}
                  </button>
                </div>
                <div className="guides">
                  {!putt && (
                    <div>
                      {leanButton(-1, 'A')}{' '}
                      {angle === 0 ? 'Flat' : (angle < 0 ? 'Hyzer ' : 'Anhyzer ') + Math.abs(angle) + '°'}{' '}
                      {leanButton(1, 'D')}
                    </div>
                  )}
                  {putt ? (
                    <>
                      {horizontal !== null && (
                        <button onClick={cancel}>
                          Reset <kbd>Esc</kbd>
                        </button>
                      )}
                      <button className="hold" onClick={begin} aria-live="polite">
                        {horizontal === null ? '↔ Lock direction' : '↕ Lock height & putt'} · Click or Space
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        title="Recenter · Q"
                        onClick={() => setSettings(stance(hole, lie, settings))}
                        disabled={busy}
                      >
                        Aim {pitch.toFixed(1)}°
                      </button>
                      <button
                        className="hold"
                        title="Drag to aim · Hold mouse or Space · Keep holding to cancel"
                        onPointerDown={(e) => {
                          e.currentTarget.setPointerCapture(e.pointerId);
                          begin();
                        }}
                        onPointerUp={release}
                        onPointerCancel={cancel}
                      >
                        {charging ? 'Release' : 'Hold to throw'}
                      </button>
                    </>
                  )}
                </div>
              </footer>
              {charging && (
                <div className="meter" role="meter" aria-label="Throw power" aria-valuenow={power}>
                  <svg viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="46" />
                    <circle cx="50" cy="50" r="46" pathLength="100" strokeDasharray={power + ' 100'} />
                  </svg>
                  <strong>{power}%</strong>
                  <small>
                    {power === 100
                      ? '+' + perfectBonus + '% power'
                      : preview
                        ? Math.round(shot.travel) + ' m'
                        : 'Release'}
                  </small>
                </div>
              )}
            </>
          )}
          {phase === 'flight' && power === 100 && style !== 'PUTT' && (
            <div className="meter perfect-release" role="status">
              <strong>Perfect!</strong>
              <small>+{perfectBonus}% power</small>
            </div>
          )}
          {phase === 'landing' && (
            <div className="notice">
              {step &&
                (earned
                  ? '✓ ' + step.title + ' · '
                  : (step.feedback?.(landed) || 'Still needed · ' + step.title) + ' · ')}
              {landed.result} · {landed.travel.toFixed(1)} m
            </div>
          )}
          {done && !panel && (
            <section className={number === holes.length - 1 ? 'summary homecoming' : 'summary'}>
              <small>
                {freePlay ? throws : throws + ' / ' + limit} {freePlay && throws === 1 ? 'throw' : 'throws'}
              </small>
              <h2>
                {freePlay
                  ? 'Hole complete'
                  : passed
                    ? number === holes.length - 1
                      ? 'Congratulations!'
                      : 'Challenge complete'
                    : step
                      ? 'Still needed · ' + step.title
                      : 'Throw limit reached'}
              </h2>
              {freePlay && best && (
                <p>
                  Personal best · {best} {best === 1 ? 'throw' : 'throws'}
                </p>
              )}
              {freePlay && bestUnsaved && <small>Personal best is available in this tab only.</small>}
              {passed && number === holes.length - 1 && (
                <p>
                  You completed all the challenges!
                  <br />
                  For more challenges, contact your favourite course designer. ❤️
                </p>
              )}
              {!finished && <p>{step ? step.tip : 'Reach the basket in ' + limit + ' throws or fewer.'}</p>}
              {!freePlay && unsaved && <small>Progress is available in this tab only.</small>}
              {passed && <button onClick={() => toggle('challenges')}>Challenges</button>}
              {freePlay && <button onClick={() => toggle('course')}>Holes</button>}
              <button className={!finished ? 'next' : ''} onClick={restartHole}>
                <kbd>R</kbd> Restart hole
              </button>
              {finished && (
                <button className="next" onClick={() => select((number + 1) % holes.length, true)}>
                  {number === holes.length - 1 ? 'Play again' : 'Next hole'} <Icon name="arrow" />
                </button>
              )}
            </section>
          )}
        </>
      )}
      {panel && (
        <div className="veil" onClick={() => toggle(panel)}>
          <section
            className={panel === 'challenges' ? 'inventory journal' : 'inventory'}
            role="dialog"
            aria-label={panel === 'bag' ? 'Disc bag' : panel === 'challenges' ? 'Challenges' : 'Holes'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{panel === 'bag' ? 'Your bag' : panel === 'challenges' ? 'Challenges' : 'Holes'}</h2>
              <button title="Close panel" onClick={() => toggle(panel)}>
                <Icon name="close" />
              </button>
            </div>
            {panel === 'challenges' ? (
              <>
                <div className="lesson">
                  <strong>
                    {hole.name} · Finish in {limit} throws or fewer
                  </strong>
                  {steps.map((item, i) => (
                    <div key={item.title}>
                      <h3>
                        {i < count ? '✓ ' : steps.length > 1 ? i + 1 + '. ' : ''}
                        {item.title}
                      </h3>
                      <p>{item.tip}</p>
                      {i === count && lastMiss && <small>Last throw · {lastMiss}</small>}
                    </div>
                  ))}
                  {number !== 0 && (
                    <small>
                      {steps.length > 1
                        ? 'In order · At least 15 m of clear flight per shot'
                        : 'At least 15 m of clear flight'}
                    </small>
                  )}
                </div>
                <button onClick={() => toggle('course')}>Holes</button>
                <button onClick={restartHole}>
                  <kbd>R</kbd> Restart hole
                </button>
                <button onClick={() => toggle('challenges')}>Back to game</button>
              </>
            ) : panel === 'bag' ? (
              <>
                <p>Speed &nbsp; / &nbsp; Glide &nbsp; / &nbsp; Turn &nbsp; / &nbsp; Fade</p>
                <div className="discs">
                  {bag.map((d, i) => (
                    <button
                      key={d.name}
                      aria-pressed={disc === i}
                      onClick={() => {
                        fx('pick');
                        selections.current[number] = i;
                        update({ disc: i });
                        toggle('bag');
                      }}
                    >
                      <i style={{ background: d.color }}>
                        <b>{d.name[0]}</b>
                      </i>
                      <small>{d.type}</small>
                      <strong>{d.name}</strong>
                      <span>{numbers(d)}</span>
                    </button>
                  ))}
                </div>
                <p>
                  Higher speed needs more power. Glide keeps the disc aloft. Negative turn bends it early.
                  Fade hooks it back as it slows.
                </p>
              </>
            ) : (
              <>
                <div className="play-modes" role="group" aria-label="Play mode">
                  <button aria-pressed={!freePlay} onClick={() => freePlay && switchMode()}>
                    Challenge Mode
                  </button>
                  <button aria-pressed={freePlay} onClick={() => !freePlay && switchMode()}>
                    Free Play Mode
                  </button>
                </div>
                <p>
                  {freePlay
                    ? 'All holes open · Any shot · Unlimited throws'
                    : completed + ' / ' + holes.length + ' holes completed'}
                </p>
                <div className="holes">
                  {holes.map((h, i) => (
                    <button
                      key={i}
                      disabled={!freePlay && i > completed}
                      aria-current={number === i}
                      onClick={() => select(i, freePlay && round[i].history.at(-1)?.result === 'Chains!')}
                    >
                      <b>{String(i + 1).padStart(2, '0')}</b>
                      <span>
                        {h.name}
                        <small>
                          Par {h.par} · {Math.round(h.length)} m · {signed(h.elevation.at(-1))} m
                        </small>
                      </span>
                      {freePlay && bests[i] && <em>Best {bests[i]}</em>}
                      {!freePlay && <em>{i < completed ? '✓' : i > completed ? 'Locked' : '–'}</em>}
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
function numbers(d) {
  return [d.speed, d.glide, d.turn, d.fade].join(' / ');
}
