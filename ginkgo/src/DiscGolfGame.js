import React, { useEffect, useMemo, useRef, useState } from 'react';
import { bag, holes, simulate, center, ground, distance, stance, tee, putting, clamp } from './course';
import { quests, matches, progress, saveKey, loadBest } from './quests';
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
  const line = Array.from({ length: 80 }, (_, i) => {
    const z = (i * hole.z) / 79;
    return center(hole, z) + ',' + -z;
  }).join(' ');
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
        <polyline
          points={line}
          stroke="#4b734c"
          strokeWidth={2 * hole.width + 14}
          fill="none"
          strokeLinecap="round"
        />
        <polyline
          points={line}
          stroke="#99b462"
          strokeWidth={2 * hole.width}
          fill="none"
          strokeLinecap="round"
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
const fresh = () => holes.map(() => []);
function signed(n) {
  return n > 0 ? '+' + n : n === 0 ? 'E' : String(n);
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
  const [ending, setEnding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [panel, setPanel] = useState('');
  const [showMap, setShowMap] = useState(true);
  const [landed, setLanded] = useState(null);
  const [best, setBest] = useState(loadBest);
  const [unsaved, setUnsaved] = useState(false);
  const [number, setNumber] = useState(() => Math.min(best.length, holes.length - 1));
  const [round, setRound] = useState(fresh);
  const [settings, setSettings] = useState(() => stance(holes[number], tee));
  const [phase, setPhase] = useState('ready');
  const [preview, setPreview] = useState(true);
  const [music, setMusic] = useState(true);
  const [sound, setSound] = useState(true);
  const [error, setError] = useState(false);
  const hole = holes[number],
    history = round[number],
    last = history.at(-1);
  const lie = last?.end || tee;
  const { steps, count, passed, over, limit } = useMemo(() => progress(number, history), [number, history]);
  const done = over;
  const step = steps[count];
  useEffect(() => {
    if (!passed || best[number] <= history.length) return;
    const next = best.slice();
    next[number] = history.length;
    setBest(next);
    try {
      localStorage.setItem(saveKey, JSON.stringify(next));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }, [passed, best, number, history.length]);
  const ready = loaded && phase === 'ready' && !done && !error && !panel;
  const putt = putting(hole, lie);
  const shot = useMemo(() => simulate(hole, settings, lie), [hole, lie, settings]);
  const completed = best.length;
  const score = best.reduce((total, n, i) => total + n - holes[i].par, 0);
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
              setRound((r) => r.map((a, i) => (i === number ? [...a, result] : a)));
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
  }, [hole, number, loaded]);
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
    clearPress();
    clearInterval(leanTimer.current);
    if (charge.current) {
      cancelAnimationFrame(charge.current.frame);
      charge.current = null;
      setPhase('ready');
      update({ power: stance(hole, lie).power });
    }
  }
  function select(i, reset = false) {
    if (i > best.length) return;
    cancel();
    if (reset) setRound(round.map((a, j) => (i === j ? [] : a)));
    setSettings(stance(holes[i], reset ? tee : round[i].at(-1)?.end || tee));
    setPanel('');
    setNumber(i);
  }
  function restartHole() {
    clearTimeout(timer.current);
    if (phase === 'flight') {
      // Stop the old flight before its finish callback can queue a landing.
      const initial = stance(hole, tee);
      engine.current.configure(initial, simulate(hole, initial), preview, tee);
    }
    setLanded(null);
    setPhase('ready');
    select(number, true);
  }
  function begin() {
    if (!ready || charge.current) return;
    fx();
    const start = performance.now();
    const meter = { expires: start + (putt ? 2680 : 2180) };
    charge.current = meter;
    setPhase('charge');
    const tick = () => {
      if (charge.current !== meter) return;
      meter.power = clamp(Math.round((performance.now() - start) / (putt ? 20 : 15)), 5, 100);
      update({ power: meter.power });
      if (performance.now() >= meter.expires) {
        cancel();
        return;
      }
      meter.frame = requestAnimationFrame(tick);
    };
    tick();
  }
  function release() {
    if (!charge.current) return;
    const meter = charge.current;
    if (performance.now() >= meter.expires) {
      cancel();
      return;
    }
    charge.current = null;
    cancelAnimationFrame(meter.frame);
    // Throw at the last displayed power, even on a low frame rate device.
    const final = { ...settings, power: meter.power };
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
      if (loaded && !error && e.code === 'KeyR' && !e.repeat && (!panel || panel === 'quests')) {
        e.preventDefault();
        restartHole();
        return;
      }
      if (phase === 'ready' && !e.repeat) {
        if (e.code === 'KeyQ') {
          toggle('quests');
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
        if (charge.current || pointer.current) cancel();
        else onClose();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat && !pointer.current) begin();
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
        case 'KeyC':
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
            <button
              className="hole-label"
              disabled={busy}
              onClick={() => toggle('course')}
              title="Scorecard · H"
            >
              <strong>{String(number + 1).padStart(2, '0')}</strong>
              <span>
                {hole.name}
                <small>
                  Par {hole.par} · {Math.round(distance(lie, hole))} m ·{' '}
                  {done ? (passed ? 'Finished' : 'Retry') : 'Shot ' + (history.length + 1)}
                </small>
              </span>
              <b>{signed(score)}</b>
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
          {!panel && !busy && !done && (
            <button className="quest-chip" title="Quest journal · Q" onClick={() => toggle('quests')}>
              <kbd>Q</kbd> {step ? step.title : '✓ Finish in the basket'} · {history.length}/{limit} throws
              {step && putt ? ' · Restart with R' : ''}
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
              <div className="reticle" style={{ transform: 'rotate(' + lean + 'deg)' }} />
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
                  <button
                    title="Recenter · C"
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
                    {charging ? 'Release' : putt ? 'Hold to putt' : 'Hold to throw'}
                  </button>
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
                    {power === 100 ? 'Hold to cancel' : preview ? Math.round(shot.travel) + ' m' : 'Release'}
                  </small>
                </div>
              )}
            </>
          )}
          {phase === 'landing' && (
            <div className="notice">
              {step &&
                (matches(step, landed) ? '✓ ' + step.title + ' · ' : 'Still needed · ' + step.title + ' · ')}
              {landed.result} · {landed.travel.toFixed(1)} m
            </div>
          )}
          {done && !panel && (
            <section className={number === holes.length - 1 ? 'summary homecoming' : 'summary'}>
              <small>
                {history.length} {history.length === 1 ? 'throw' : 'throws'} · Par {hole.par} ·{' '}
                {signed(history.length - hole.par)}
              </small>
              <h2>
                {passed
                  ? number === holes.length - 1
                    ? 'Course complete'
                    : 'Challenge complete'
                  : step
                    ? 'Still needed · ' + step.title
                    : 'Throw limit reached'}
              </h2>
              {!passed && <p>{step ? step.tip : 'Reach the basket in ' + limit + ' throws or fewer.'}</p>}
              {unsaved && <small>Progress is available in this tab only.</small>}
              {passed && <button onClick={() => toggle('quests')}>Quests</button>}
              <button className={!passed ? 'next' : ''} onClick={restartHole}>
                <kbd>R</kbd> Restart hole
              </button>
              {passed && (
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
            className={panel === 'quests' ? 'inventory journal' : 'inventory'}
            role="dialog"
            aria-label={panel === 'bag' ? 'Disc bag' : panel === 'quests' ? 'Quest journal' : 'Scorecard'}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{panel === 'bag' ? 'Your bag' : panel === 'quests' ? 'Quest journal' : 'Scorecard'}</h2>
              <button title="Close panel" onClick={() => toggle(panel)}>
                <Icon name="close" />
              </button>
            </div>
            {panel === 'quests' ? (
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
                    </div>
                  ))}
                  {number !== 0 && (
                    <small>
                      {steps.length > 1
                        ? 'In order · 15 m of clear flight per shot'
                        : 'At least 15 m of clear flight'}
                    </small>
                  )}
                </div>
                <button onClick={() => toggle('course')}>All challenges</button>
                <button onClick={restartHole}>
                  <kbd>R</kbd> Restart hole
                </button>
                <button onClick={() => toggle('quests')}>Back to game</button>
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
                <p>
                  {completed} / {holes.length} mastered · Best score {signed(score)} · Finish each challenge
                  to unlock the next hole
                </p>
                <div className="holes">
                  {holes.map((h, i) => (
                    <button
                      key={i}
                      disabled={i > completed}
                      aria-current={number === i}
                      onClick={() => select(i)}
                    >
                      <b>{String(i + 1).padStart(2, '0')}</b>
                      <span>
                        {h.name}
                        <small>
                          Par {h.par} · {Math.round(h.length)} m · {signed(h.elevation.at(-1))} m
                        </small>
                        <small>{quests[i].map((q) => q.title).join(' → ')}</small>
                      </span>
                      <em>{best[i] ? '✓ ' + best[i] : i > completed ? 'Locked' : '–'}</em>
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
