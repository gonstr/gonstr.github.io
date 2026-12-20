import { isForehand, releaseAngle, switchStyle } from './flightPath';
import { windLabel, withWind } from './wind';
import { david, invitationFor, matchFor } from './matches';
import { playerCheckpoint, rethrowPlayer, planRethrow, chooseThrow, finishThrow, partnerAtTee, nextStarter, holed } from './partner';
import React, { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import {
  timedPutt,
  puttTarget,
  puttRhythm,
  chargePower,
  missSeverity,
  isPerfect,
  perfectBonus,
  bag,
  bagRanges,
  holes as starter,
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
import { scorecard, relative, matchResult } from './scorecard';
import { loadSoloTee, saveFreeTee, saveTee, teeIndex } from './lastTee';
import { loadBest, recordBest } from './freePlay';
import { loadPhysics } from './physics';
import { woodsAudio } from './woodsAudio';
import { previewPlan, smoothAim } from './aim';
import { createFairway, disposeCourse } from './fairway';
import { localPlayers } from './localGolfers';
import { mulliganLimit, viewLimit, startLocal, golferStance, localStance, recordLocal, advanceLocal, takeMulligan, playerCharge, playerRelease, playerTarget } from './localRound';
import { Picker, LocalStatus, LocalScores, Score } from './LocalPlay';
import terrainUrl from './taby.bin';
import { makeAtlas, playCourse } from './courseMap';
import './DiscGolfGame.css';
import './LocalPlay.css';
import OnlinePlay, { onlineEnabled, invitationCode } from './OnlinePlay';

const icons = {
  music:
    'M9 17V5l12-2v12 M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0 M21 15a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
  musicOff: 'M3 3l18 18 M9 17v-6 M9 5l12-2v12 M9 17a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0 M14 15q0 2.5 3.5 2.5',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',
  close: 'M6 6l12 12M6 18L18 6',
  retry: 'M3 4v6h6 M3 10a9 9 0 1 1 1.5 7',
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
  const span = Math.max(hole.z + 58, (Math.max(...hole.line) - Math.min(...hole.line) + 32) / 0.72);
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
        viewBox={[mid - span * 0.36, -(hole.z + span) / 2, span * 0.72, span].join(' ')}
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
        {hole.markers?.map(({id,pad,target}) => (
          <g key={id} opacity="0.85">
            {id !== '8A' && <rect x={pad.x-2} y={-pad.z-2} width="4" height="4" fill="white" />}
            {id !== hole.frame.id && <circle cx={target.x} cy={-target.z} r="2.4" fill="#ffda52" />}
          </g>
        ))}
        {hole.keyTrees?.map(({ x, z, objectId }) => (
          <circle key={objectId || z} cx={x} cy={-z} r="1.55" fill="#224632" />
        ))}
        {hole.island && (
          <circle cx={hole.x} cy={-hole.z} r="10" stroke="white" strokeDasharray="2 1" fill="none" />
        )}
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
const puttLoop = Array.from({ length: 121 }, (_, i) => {
  const phase = (i * Math.PI) / 60;
  return [-100 * Math.cos(phase), -33 * Math.sin(2 * phase)].join(',');
}).join(' ');
function PuttMeter({ meters, reading, released, golfer }) {
  const dot = useRef();
  const radius = 100 * puttTarget(meters, 0).radius;
  useLayoutEffect(() => {
    if (released) return;
    const rhythm = puttRhythm(meters);
    const start = performance.now();
    let frame;
    function tick(now) {
      const elapsed = Math.max(0, now - start);
      const p = golfer ? playerTarget(golfer, meters, elapsed, rhythm) : puttTarget(meters, elapsed, rhythm);
      // Sample what was actually drawn so slow frames don't shift the release.
      reading.current = p;
      dot.current.setAttribute('transform', 'translate(' + p.x * 100 + ' ' + -p.y * 100 + ')');
      frame = requestAnimationFrame(tick);
    }
    tick(start);
    return () => {
      cancelAnimationFrame(frame);
      reading.current = null;
    };
  }, [meters, reading, released, golfer]);
  return (
    <svg className={released ? 'putt-meter released' : 'putt-meter'} viewBox="-120 -52 240 104" aria-hidden="true">
      <polyline points={puttLoop} fill="none" stroke="#fffc" strokeWidth="2" strokeDasharray="2 5" />
      <circle r={radius} fill="#b8ec8c55" stroke="#e0ffb9" strokeWidth="2.5" />
      <circle r="2.5" fill="white" />
      <circle ref={dot} r={Math.min(6, radius * 0.62)} fill="#ffe389" stroke="#503807" strokeWidth="1.5" />
    </svg>
  );
}

function MatchResult({ card, onContinue, onScores }) {
  const { name, key } = card.match;
  return (
    <section className="summary match-result" role="dialog" aria-label="Match result">
      <small>
        Täby · {card.played} {card.played === 1 ? 'hole' : 'holes'} played · Par {card.par}
      </small>
      <h2>{matchResult(card)}</h2>
      <div className="final-scores">
        {['you', key].map((id) => (
          <div key={id}>
            <span>{id === 'you' ? 'Anna' : name}</span>
            <strong>{relative(card[id], card.par)}</strong>
            <small>
              {card[id]} {card[id] === 1 ? 'throw' : 'throws'}
            </small>
          </div>
        ))}
      </div>
      <button onClick={onScores}>
        <kbd>C</kbd> Scorecard
      </button>
      <button className="next" onClick={onContinue}>
        Continue <Icon name="arrow" />
      </button>
    </section>
  );
}

function Scorecard({ card, current }) {
  const { name, key, first, last } = card.match;
  return (
    <table className="match-card">
      <caption>
        Täby · Holes {first}–{last} · {card.played} of {card.rows.length} completed
      </caption>
      <thead>
        <tr>
          <th>Hole</th>
          <th>Par</th>
          <th>You</th>
          <th>{name}</th>
        </tr>
      </thead>
      <tbody>
        {card.rows.map(({ hole, score }) => (
          <tr key={hole.n} aria-current={hole === current ? 'step' : undefined}>
            <th scope="row">
              <span>{hole.n}</span>
            </th>
            <td>{hole.par}</td>
            <td><Score throws={score?.you} par={hole.par} /></td>
            <td><Score throws={score?.[key]} par={hole.par} /></td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row">Total throws</th>
          <td>{card.par}</td>
          <td>{card.you}</td>
          <td>{card[key]}</td>
        </tr>
        <tr>
          <th scope="row" colSpan={2}>
            To par
          </th>
          <td>{relative(card.you, card.par)}</td>
          <td>{relative(card[key], card.par)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

const freshHole = () => ({ history: [], throws: 0 });
const fresh = (course = starter) => course.map(freshHole);
function signed(n) {
  return n > 0 ? '+' + n : String(n);
}
export default function DiscGolfGame({ onClose, special = false }) {
  const [screen, setScreen] = useState(() => !special && onlineEnabled && invitationCode() ? 'online' : 'main');
  const [saved, setSaved] = useState(null);
  const [lineup, setLineup] = useState(null);
  const pickingCourse = screen === 'localCourses';
  const soloPicker = screen === 'soloPlayer';
  const previousMenu = soloPicker ? 'courses' : screen === 'players' ? 'localCourses' : 'main';
  const [taby, setTaby] = useState(null);
  const [terrainError, setTerrainError] = useState(false);
  const restoring = screen === 'round' && saved.mode === 'taby' && !taby;
  const menu = screen !== 'round' || restoring;
  const back = screen === 'main' ? onClose : () => setScreen('main');
  useEffect(() => {
    if (!menu || screen === 'online') return;
    function escape(event) {
      if (event.key !== 'Escape' || event.repeat) return;
      if (screen === 'main') onClose();
      else setScreen(previousMenu);
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [menu, screen, previousMenu, onClose]);
  function play(course) {
    setLineup(null);
    if (pickingCourse) {
      setSaved({ mode: course === 'taby' ? 'taby' : 'free' });
      setScreen('players');
      return;
    }
    setSaved(loadSoloTee(course, special));
    setTerrainError(false);
    setScreen(special ? 'round' : 'soloPlayer');
  }
  const [bests, setBests] = useState(() =>
    Object.fromEntries(starter.map((h) => [h.name, loadBest(h.name)])),
  );
  useEffect(() => {
    if (!restoring || terrainError) return;
    const controller = new AbortController();
    fetch(terrainUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Terrain unavailable');
        return response.arrayBuffer();
      })
      .then((buffer) => {
        if (controller.signal.aborted) return;
        const course = playCourse(makeAtlas('taby', new Uint16Array(buffer)));
        const records = Object.fromEntries(course.map((h) => [h.name, loadBest(h.name)]));
        setBests((old) => ({ ...old, ...records }));
        setTaby(course);
      })
      .catch(() => {
        if (!controller.signal.aborted) setTerrainError(true);
      });
    return () => controller.abort();
  }, [terrainError, restoring]);

  if (screen === 'online') {
    return <OnlinePlay Round={Round} onMenu={back} {...{ bests, setBests }} />;
  }
  if (soloPicker || screen === 'players') {
    return (
      <Picker
        solo={soloPicker}
        course={saved.mode === 'taby' ? 'Täby Disc Golf' : 'Homeward'}
        onBack={() => setScreen(previousMenu)}
        onPlay={(players, preview) => {
          if (soloPicker) setSaved({ ...saved, golfer: players[0], preview: !!players[0].directorsView && preview });
          else {
            setSaved({ ...saved, preview });
            setLineup(players);
          }
          setTerrainError(false);
          setScreen('round');
        }}
      />
    );
  }
  if (screen !== 'round') {
    const main = screen === 'main';
    const showModes = main && !special;
    const playType = pickingCourse ? 'Local multiplayer' : 'Free play';
    return (
      <div className="flight-game golf-menu" role="dialog" aria-modal="true" aria-label="Disc golf">
        <section className="golf-choices" key={screen}>
          <button className="menu-back" onClick={back}>
            <Icon name={main ? 'close' : 'arrow'} /> {main ? 'Close' : 'Main menu'}
          </button>
          <h1>
            {special ? 'Disc Golf' : showModes ? 'Disc golf' : 'Choose a course'}
            {special && <span className="golf-dedication">Two special modes made for Anna</span>}
          </h1>
          {showModes ? (
            <>
              <button className="golf-choice" autoFocus onClick={() => setScreen('courses')}>
                Singleplayer <Icon name="arrow" />
              </button>
              <button className="golf-choice" onClick={() => setScreen('localCourses')}>
                <span>Local multiplayer<small>2–4 players on one PC</small></span>
                <Icon name="arrow" />
              </button>
              <button className="golf-choice" disabled={!onlineEnabled} onClick={() => setScreen('online')}>
                <span>Online multiplayer<small>{onlineEnabled ? 'Private rooms for 2–4 friends' : 'Coming soon'}</small></span>
                <Icon name="arrow" />
              </button>
            </>
          ) : (
            <>
              <button className="golf-choice" autoFocus onClick={() => play('homeward')}>
                <span>
                  {special ? 'Shot Challenges' : 'Homeward'}
                  <small>{special ? 'Homeward · 9 holes' : `9 holes · ${playType}`}</small>
                </span>
                <Icon name="arrow" />
              </button>
              <button className="golf-choice" onClick={() => play('taby')}>
                <span>
                  {special ? 'A Disc Golf Story' : 'Täby Disc Golf'}
                  <small>{special ? 'Täby Disc Golf · 18 holes' : `18 holes · ${playType}`}</small>
                </span>
                <Icon name="arrow" />
              </button>
            </>
          )}
          {special && (
            <a className="public-golf-link" href="/discgolf/">Play regular Disc Golf →</a>
          )}
        </section>
      </div>
    );
  }
  // Wait for the saved course before mounting the renderer or saving a new tee.
  if (restoring) {
    return (
      <div className="flight-game" role="dialog" aria-label="Disc golf">
        {terrainError ? (
          <section className="summary">
            <h2>Couldn’t load Täby</h2>
            <button onClick={back}>Main menu</button>
            <button className="next" onClick={() => setTerrainError(false)}>
              Retry
            </button>
          </section>
        ) : (
          <div className="notice">Opening Täby…</div>
        )}
      </div>
    );
  }
  return <Round onMenu={back} {...{ saved, taby, bests, setBests, lineup, special }} />;
}

function RoundMenu({ online, hole, onResume, onLeave }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const menu = dialog.current;
    menu.showModal();
    return () => menu.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="round-menu"
      aria-label="Round menu"
      onCancel={onResume}
      onClick={(event) => { if (event.target === dialog.current) onResume(); }}
    >
      <section>
        <small>{hole}</small>
        <h2>Round menu</h2>
        {online && <p>The online round continues while this menu is open.</p>}
        <button className="resume" onClick={onResume}>Resume <kbd>Esc</kbd></button>
        <button onClick={onLeave}>Leave round</button>
      </section>
    </dialog>
  );
}

export function Round({ onMenu, saved, taby, bests, setBests, lineup, online, special = false, previewHoles }) {
  const course = useRef({});
  useEffect(() => {
    const resource = course.current;
    return () => disposeCourse(resource);
  }, []);
  const [panel, setPanel] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  function openMenu() {
    cancel();
    setMenuOpen(true);
  }
  const host = useRef(),
    pin = useRef(),
    angles = useRef(),
    angleTimer = useRef(),
    engine = useRef(),
    audio = useRef();
  const charge = useRef(null),
    powerMeter = useRef(null),
    pointer = useRef(null),
    leanTimer = useRef(),
    timer = useRef();
  const reading = useRef(null);
  const checkpoint = useRef(null);
  const [ending, setEnding] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [showMap, setShowMap] = useState(true);
  const [landed, setLanded] = useState(null);
  const mode = saved.mode;
  const freePlay = mode !== 'challenge';
  const inTaby = mode === 'taby';
  const story = special && inTaby;
  const holes = useMemo(() => (previewHoles || (inTaby ? taby : playCourse(makeAtlas('homeward')))).map(withWind),
    [previewHoles, inTaby, taby]);
  const [sharedPC, setLocal] = useState(() => !online && lineup && startLocal(lineup));
  const local = online?.room.game || sharedPC;
  const watching = !!online && online.seat !== local.turn;
  const finishOnline = online?.finish;
  const flight = online?.flight;
  const remote = watching && online.aim;
  const soloGolfer = saved.golfer;
  const golfer = local ? lineup[local.turn] : soloGolfer;
  const ranges = useMemo(() => bagRanges(golfer), [golfer]);
  const [completed, setCompleted] = useState(loadCompleted);
  const [unsaved, setUnsaved] = useState(false);
  const [number, setNumber] = useState(() => online?.room.number ?? teeIndex(saved, holes, completed));
  const [bestUnsaved, setBestUnsaved] = useState(false);
  const [round, setRound] = useState(() => {
    const initial = fresh(holes);
    if (story && matchFor(holes[number].n) && typeof saved.paired?.opens === 'boolean') {
      holes.forEach((h, i) => {
        initial[i].score = saved.paired.scores?.[h.n];
      });
      initial[number].partner = partnerAtTee(holes[number], saved.paired.opens, saved.paired.flower === true);
    }
    return initial;
  });
  const [settings, setSettings] = useState(() => {
    if (local) return localStance(local, lineup, holes[number]);
    const initial = golferStance(soloGolfer, holes[number], tee);
    if (!freePlay) initial.disc = teeDisc(number);
    return initial;
  });
  // Remember each hole's bag selection separately from the automatic putter.
  const selections = useRef({ [number]: settings.disc });
  const [phase, setPhase] = useState('ready');
  const pending = local?.pending;
  const [soloPreview, setPreview] = useState(special || !!saved.preview);
  const [viewActive, setViewActive] = useState(false);
  const [soloViews, setSoloViews] = useState(0);
  const [soloRetries, setSoloRetries] = useState(0);
  const fullGuide = online ? online.room.preview !== false : local ? saved.preview : soloPreview;
  const director = golfer?.directorsView && !watching && !(local ? fullGuide : saved.preview);
  const viewsLeft = viewLimit - (local ? local.viewsUsed ?? 0 : soloViews);
  const preview = !!fullGuide || !!(director && viewActive);
  const canChangeGuide = director ? viewsLeft > 0 && !viewActive : !local;
  const guideName = director ? 'Director’s Cut' : 'Aim assist';
  const guideLabel = director ? guideName + (viewActive ? ' · On' : ' · ' + viewsLeft + '/' + viewLimit)
    : local ? (preview ? 'Flight path' : 'Short guide') : guideName;
  function changeGuide() {
    if (!canChangeGuide) return;
    if (director) setViewActive(true);
    else setPreview(visible => !visible);
  }
  const [music, setMusic] = useState(true);
  const [sound, setSound] = useState(true);
  const [error, setError] = useState(false);
  const hole = holes[number];
  const holeLabel = (h, i) => 'Hole ' + (h.n || i + 1) + '/' + (inTaby ? 18 : holes.length);
  const entry = local ? local.players[local.turn] : round[number];
  const { history, partner } = entry;
  const throws = local ? entry.shots : entry.throws;
  const invite = story && invitationFor(hole.n);
  const match = partner ? matchFor(hole.n) : invite;
  const guest = match?.name;
  const davidEnd = partner && match === david && Number(hole.n) === david.last;
  const card = useMemo(
    () => (partner ? scorecard(holes, round, match) : null),
    [partner, holes, round, match],
  );
  const totals =
    card && 'You ' + relative(card.you, card.par) + ' · ' + guest + ' ' + relative(card[match.key], card.par);
  const [rethrowHole, setRethrowHole] = useState(
    () => saved.paired?.rethrowHole ?? (partner && match === david ? '6' : undefined),
  );
  useEffect(() => {
    if (!entry.retry) return;
    setRethrowHole('used');
    const notice = setTimeout(() => {
      setRound((r) => r.map((a, i) => (i === number ? { ...a, retry: null } : a)));
    }, 3200);
    return () => clearTimeout(notice);
  }, [entry.retry, number]);
  const opens = partner?.opens;
  const flower = partner?.flower;
  useEffect(() => {
    if (lineup || previewHoles) return;
    if (!special) return saveFreeTee(mode, hole);
    saveTee(
      mode,
      hole,
      card
        ? { opens, flower, scores: card.scores, rethrowHole: match === david ? rethrowHole : undefined }
        : undefined,
    );
  }, [mode, hole, opens, flower, card, match, rethrowHole, lineup, special, previewHoles]);
  const [partnerAim, setPartnerAim] = useState(0);
  const computer = !!partner?.turn;
  const otherLie = partner?.last?.end || tee;
  const last = history.at(-1);
  const lie = last?.end || tee;
  const { steps, count, passed, over, limit } = useMemo(
    () => progress(number, history, freePlay),
    [number, history, freePlay],
  );
  const done = local ? !!local.complete : over && (!partner || holed(partner.last));
  const invitation = done && invite && !entry.answer;
  const goodbye = done && hole.n === '18' && partner;
  const showResult = done && (davidEnd || goodbye) && !entry.resultSeen;
  function continueMatch() {
    setRound((r) => r.map((a, i) => (i === number ? { ...a, resultSeen: true } : a)));
  }
  const cinematic =
    (entry.moment && !entry.moment.watched) || entry.answer === 'hug' || (goodbye && !entry.walked);
  const scene = showResult
    ? null
    : entry.moment ||
      (invitation || (done && invite === david)
        ? 'ask'
        : entry.answer === 'hug' || entry.answer === 'yes'
          ? 'hug'
          : goodbye
            ? 'walk'
            : null);
  function answer(value) {
    if (invite === david && value === 'yes') setRethrowHole(planRethrow());
    setRound((r) =>
      r.map((a, i) => {
        if (i === number) return { ...a, answer: value };
        // A new invitation starts a new match, including holes previously skipped.
        return value !== 'no' && matchFor(holes[i].n) === invite ? freshHole() : a;
      }),
    );
  }
  const finished = freePlay ? done : passed;
  const best = bests[hole.name];
  useEffect(() => {
    if (previewHoles || lineup || !freePlay || !over) return;
    const record = recordBest(hole.name, throws, best);
    setBestUnsaved(record.unsaved);
    if (record.best !== best) {
      setBests((scores) => ({ ...scores, [hole.name]: record.best }));
    }
  }, [freePlay, over, hole.name, number, throws, best, setBests, lineup, previewHoles]);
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
    if (freePlay || !completed) return;
    try {
      // Replace legacy throw counts without rolling back progress from another tab.
      if (completed >= loadCompleted()) localStorage.setItem(saveKey, String(completed));
      setUnsaved(false);
    } catch {
      setUnsaved(true);
    }
  }, [completed, freePlay]);
  const ready = !watching && !flight && !local?.pending && loaded && !cinematic && !computer && phase === 'ready' && !done && !error && !panel;
  const putt = putting(hole, lie, golfer?.puttRange);
  useLayoutEffect(() => {
    if (local && !local.complete && !local.pending) setSettings(localStance(local, lineup, hole));
  }, [local, lineup, hole]);
  function resetAim() {
    showAngles();
    setSettings(local ? localStance(local, lineup, hole, settings) : golferStance(soloGolfer, hole, lie, settings));
  }
  function recordPending(game) {
    return game.pending ? recordLocal(game, lineup, hole, game.pending) : game;
  }
  function decideRetry(retry) {
    if (online) online.send(retry ? 'retry' : 'keep');
    else setLocal(retry ? takeMulligan : recordPending);
  }
  function nextLocalHole() {
    setLocal(advanceLocal);
    setNumber(number + 1);
    setLanded(null);
  }
  const remoteCharge = phase === 'ready' && !flight && !!remote?.charging;
  const idlePreview = phase === 'ready' && !remoteCharge && !flight;
  const shot = useMemo(
    () => simulate(hole, previewPlan(settings, idlePreview), lie),
    [hole, lie, settings, idlePreview],
  );
  const { lean, power, style, disc, aim, pitch } = settings;
  const angle = releaseAngle(settings);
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
  function showAngles() {
    const label = angles.current;
    label.classList.add('visible');
    clearTimeout(angleTimer.current);
    angleTimer.current = setTimeout(() => label.classList.remove('visible'), 1500);
  }
  function changeStyle() {
    if (lean) showAngles();
    if (!putt) update({ style: switchStyle(style) });
  }
  useEffect(() => {
    if (!loaded) return;
    try {
      engine.current = createFairway(
        host.current,
        { pin: pin.current, angles: angles.current, course: course.current },
        hole,
        (result, bot) => {
          if (special && hole.id === 8 && result.result === 'Chains!') setEnding(true);
          setLanded(result);
          setPhase('landing');
          timer.current = setTimeout(
            () => {
              if (lineup) {
                if (finishOnline) finishOnline();
                else setLocal((game) => recordLocal(game, lineup, hole, result));
                setPhase('ready');
                return;
              }
              const roll = Math.random();
              const before = checkpoint.current;
              setRound((r) =>
                r.map((entry, i) => {
                  if (i !== number) return entry;
                  const next = finishThrow(entry, result, bot, freePlay, hole, roll);
                  return !bot && before ? { ...next, checkpoint: before } : next;
                }),
              );
              if (!bot) setSettings((s) => golferStance(soloGolfer, hole, result.end, s));
              setPhase('ready');
            },
            result.result === 'Chains!' ? 750 : 1100,
          );
        },
        special && ((sequence) => {
          if (sequence?.kind) {
            setRound((r) =>
              r.map((a, i) => {
                if (i !== number || a.moment !== sequence) return a;
                const hold = sequence.finished && hole.n !== '18';
                return { ...a, moment: hold ? { ...sequence, watched: true } : null };
              }),
            );
          } else if (sequence === 'hug' || sequence === 'walk') {
            setRound((r) =>
              r.map((a, i) =>
                i !== number ? a : sequence === 'hug' ? { ...a, answer: 'yes' } : { ...a, walked: true },
              ),
            );
          } else setEnding(false);
        }),
        lineup && ((scene, group, h) => localPlayers(scene, group, h, lineup)),
        soloGolfer?.model,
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
  }, [hole, number, loaded, freePlay, lineup, finishOnline, special, soloGolfer]);

  // Send a short preview while aiming. The release itself is sampled locally.
  const sendOnline = online?.send;
  const latestPlan = useRef(settings);
  useLayoutEffect(() => { latestPlan.current = settings; }, [settings]);
  useEffect(() => {
    if (!sendOnline || watching || done || flight || local.pending || !loaded ||
        (phase !== 'ready' && phase !== 'charge')) return;
    // Sample the latest input on a fixed cadence, even during continuous dragging.
    let sent;
    function transmit() {
      if (sent === latestPlan.current) return;
      sent = latestPlan.current;
      sendOnline('aim', { plan: sent, charging: phase === 'charge' });
    }
    transmit();
    const timer = setInterval(transmit, 50);
    return () => clearInterval(timer);
  }, [sendOnline, watching, done, flight, local, loaded, phase]);

  const wasCharging = useRef(false);
  useLayoutEffect(() => {
    const started = remoteCharge && !wasCharging.current;
    wasCharging.current = remoteCharge;
    if (!remote || flight || phase !== 'ready') return;
    // The first charge sample starts near zero, not at the previous stance power.
    if (started) {
      setSettings(remote.aim);
      return;
    }
    const from = latestPlan.current;
    const start = performance.now();
    let frame;
    function draw(now) {
      const t = clamp((now - start) / 60, 0, 1);
      setSettings(smoothAim(from, remote.aim, t));
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [remote, remoteCharge, flight, phase]);
  const playingFlight = useRef(null);
  useEffect(() => {
    if (!loaded || !engine.current || !flight || playingFlight.current === flight) return;
    playingFlight.current = flight;
    const final = flight.shot.settings;
    setPanel('');
    setSettings(final);
    engine.current.configure(final, flight.shot, false, lie);
    if (watching && isPerfect(final)) audio.current?.play('perfect');
    engine.current.launch((event) => audio.current?.play(event), flight);
    setPhase('flight');
  }, [flight, loaded, lie, watching]);
  useEffect(() => {
    if (!loaded || !engine.current || flight || (local?.pending && !finishOnline)) return;
    if (finishOnline && (done || local.pending)) {
      engine.current.configure(settings, shot, false, lie);
      return;
    }
    if (entry.retry) {
      engine.current.story('rethrow');
      return;
    }
    engine.current.flower(!!partner?.flower);
    if (scene) {
      engine.current.story(scene);
    } else if (done && holed(last)) {
      engine.current.showBasket(last);
    } else if (computer && phase === 'ready' && !panel) {
      const plan = chooseThrow(hole, partner, Math.random, rethrowHole);
      const game = engine.current;
      setPartnerAim(plan.aim);
      game.configure(plan, simulate(hole, plan, otherLie), false, otherLie, true);
      // Let the first frame on the new lie render before timing the wind-up.
      game.charging(0);
      let readyAt;
      let frame;
      function prepare(now) {
        readyAt ??= now + 1250;
        const t = Math.max(0, Math.min(1, (now - readyAt) / 550));
        game.charging(0.72 * t * t * (3 - 2 * t));
        if (t < 1) {
          frame = requestAnimationFrame(prepare);
          return;
        }
        game.launch((event) => audio.current?.play(event));
        setPhase('flight');
      }
      frame = requestAnimationFrame(prepare);
      return () => cancelAnimationFrame(frame);
    } else if (!computer && (phase === 'ready' || phase === 'charge')) {
      const guide = done || putt ? false : preview ? true : 'short';
      engine.current.configure(settings, shot, guide, lie, false, !!partner);
      engine.current.charging(phase === 'charge' || remoteCharge ? power / 100 : 0);
    }
  }, [
    phase,
    settings,
    preview,
    putt,
    shot,
    lie,
    power,
    done,
    last,
    loaded,
    scene,
    entry.retry,
    local?.pending,
    flight,
    remoteCharge,
    finishOnline,
    rethrowHole,
    computer,
    hole,
    partner,
    otherLie,
    panel,
  ]);
  function clearPress() {
    pointer.current = null;
  }
  function cancel() {
    clearPress();
    clearInterval(leanTimer.current);
    if (charge.current) {
      cancelAnimationFrame(charge.current.frame);
      charge.current = null;
      setPhase('ready');
      update({ power: stance(hole, lie, settings, golfer?.puttRange).power, late: false });
    }
  }
  const lastHole = inTaby ? hole.n === '18' : number === holes.length - 1;
  const nextHole = lastHole ? 0 : hole.n === '8A' ? 8 : number + 1;
  function select(i, reset = false, advance = false) {
    if (!freePlay && i > completed) return;
    cancel();
    if (advance && lastHole) {
      setSoloViews(0);
      setSoloRetries(0);
    } else if (viewActive) setSoloViews(n => n + 1);
    setViewActive(false);
    // The picker can jump ahead in a paired round, or return to a paused lie.
    const target = story && matchFor(holes[i].n);
    const pairedDestination = target && target === match && (partner || entry.answer === 'yes');
    if (!advance && target && !!pairedDestination !== !!round[i].partner) reset = true;
    if (reset) {
      const nextEntry = freshHole();
      if (pairedDestination) {
        const starts = partner && done && i === number + 1 ? nextStarter(entry) : round[i].partner?.opens;
        nextEntry.partner = partnerAtTee(holes[i], starts, partner?.flower);
      }
      // Keep the last completed score until both players finish the replay.
      if (nextEntry.partner) nextEntry.score = round[i].score;
      setRound(round.map((a, j) => (i === j ? nextEntry : a)));
    }
    const nextLie = reset ? tee : round[i].history.at(-1)?.end || tee;
    const next = golferStance(soloGolfer, holes[i], nextLie);
    const saved = reset && i !== number ? undefined : selections.current[i];
    const current = selections.current[number];
    selections.current[i] = saved ?? (freePlay ? current : teeDisc(i, current));
    if (next.style !== 'PUTT') next.disc = selections.current[i];
    if (phase === 'flight' || phase === 'landing') {
      // Stop the old flight before its finish callback can queue a landing.
      engine.current.configure(next, simulate(holes[i], next, nextLie), preview, nextLie);
    }
    setSettings(next);
    setPanel('');
    setNumber(i);
  }
  const throwing = phase === 'flight' || phase === 'landing';
  const ownFlight = throwing && !computer;
  const soloDavid = soloGolfer?.mulligan;
  const retryLabel = soloDavid ? 'Mulligan · ' + (mulliganLimit - soloRetries) + '/' + mulliganLimit
    : inTaby ? 'Rethrow' : 'Restart hole';
  const canRetry = (ownFlight || !!entry.checkpoint || (!inTaby && !soloDavid)) &&
    (!soloDavid || soloRetries < mulliganLimit);
  function retryThrow() {
    if (!canRetry) return;
    if (soloDavid) setSoloRetries(n => n + 1);
    if (!inTaby && !soloDavid) {
      clearTimeout(timer.current);
      setLanded(null);
      setPhase('ready');
      select(number, true);
      return;
    }

    cancel();
    const before = ownFlight ? checkpoint.current : entry.checkpoint;
    const previousLie = before.history.at(-1)?.end || tee;
    const next = { ...before.settings, power: stance(hole, previousLie, before.settings, golfer?.puttRange).power, late: false };
    if (next.style !== 'PUTT') selections.current[number] = next.disc;
    setSettings(next);
    setPanel('');
    if (!ownFlight) {
      // A disc already in the air belongs to the partner. Let it score normally.
      setRound((r) => r.map((a, i) => (i === number ? rethrowPlayer(a, computer && throwing) : a)));
      if (computer && throwing) return;
    } else {
      clearTimeout(timer.current);
      engine.current.configure(next, simulate(hole, next, previousLie), preview, previousLie, false, !!partner);
    }
    setLanded(null);
    setPhase('ready');
  }
  function begin() {
    if (!ready || charge.current) return;
    fx();
    if (putt) {
      if (reading.current === null) return;
      const value = reading.current;
      reading.current = null;
      const puttShot = timedPutt(hole, lie, value, golfer?.puttRange, golfer?.effects);
      if (local) puttShot.player = local.turn;
      launch(puttShot);
      return;
    }
    const meter = { start: performance.now(), meters: distance(lie, hole) };
    charge.current = meter;
    setPhase('charge');
    const tick = () => {
      if (charge.current !== meter) return;
      const elapsed = playerCharge(performance.now() - meter.start, golfer, meter.meters);
      const sample = chargePower(elapsed);
      if (sample.late) powerMeter.current?.style.setProperty('--drift', missSeverity(elapsed));
      if (sample.power !== meter.power || sample.late !== meter.late) {
        Object.assign(meter, sample);
        update(sample);
      }
      if (missSeverity(elapsed) < 1) meter.frame = requestAnimationFrame(tick);
    };
    tick();
  }
  function release() {
    if (!charge.current) return;
    const meter = charge.current;
    // Sample at release so a skipped frame cannot award or miss the bonus.
    const elapsed = playerCharge(performance.now() - meter.start, golfer, meter.meters);
    const shot = playerRelease(settings, elapsed, golfer, throws);
    if (director && viewActive) {
      shot.directorsView = true;
      setViewActive(false);
      if (!local) setSoloViews(n => n + 1);
    }
    charge.current = null;
    cancelAnimationFrame(meter.frame);
    if (isPerfect(shot)) fx('perfect');
    launch(shot);
  }
  function launch(final) {
    if (online) {
      if (watching || flight) return;
      const recording = engine.current.record(final, lie);
      if (online.send('throw', { flight: recording })) {
        setSettings(final);
        setPhase('sending');
      } else setPhase('ready');
      return;
    }
    checkpoint.current = !local && (inTaby || soloDavid) ? playerCheckpoint(entry, settings) : null;
    const path = simulate(hole, final, lie);
    setSettings(final);
    engine.current.configure(final, path, false, lie, false, !!partner);
    engine.current.launch((event) => audio.current?.play(event));
    setPhase('flight');
  }
  function tilt(step) {
    if (putt) return;
    showAngles();
    setSettings((s) => ({ ...s, lean: clamp(s.lean + step, -35, 35) }));
  }
  useEffect(() => {
    function down(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        // Don't let the browser dismiss a dialog opened by this same keypress.
        e.preventDefault();
        if (e.repeat) return;
      }
      if (menuOpen) {
        if (e.key === 'Escape') setMenuOpen(false);
        return;
      }
      if (pending) {
        if (e.key === 'Escape') openMenu();
        if (watching) return;
        if (e.repeat) return;
        if (e.code === 'KeyR') decideRetry(true);
        if (e.code === 'Enter' && e.target.tagName !== 'BUTTON') {
          e.preventDefault();
          decideRetry(false);
        }
        return;
      }
      const retryKey = !local && e.code === 'KeyR' && !e.repeat && loaded && !error;
      if (inTaby && retryKey && !panel && !entry.retry) {
        e.preventDefault();
        retryThrow();
        return;
      }
      if (invitation || entry.retry) return;
      if (showResult) {
        if (e.repeat) return;
        if (e.code === 'KeyC' || (panel && e.key === 'Escape')) toggle('scorecard');
        else if (!panel && (e.code === 'Space' || e.key === 'Enter')) {
          e.preventDefault();
          continueMatch();
        }
        return;
      }
      if (ending || cinematic) {
        if (e.key === 'Escape' || e.code === 'Space') {
          e.preventDefault();
          engine.current?.skipEnding();
        }
        return;
      }
      if (!audio.current && e.key !== 'Escape') fx();
      if (!inTaby && retryKey && (!panel || panel === 'challenges')) {
        e.preventDefault();
        retryThrow();
        return;
      }
      if (computer && e.key !== 'Escape') return;
      if (phase === 'ready' && !e.repeat) {
        if (local && (e.code === 'KeyC' || e.code === 'KeyH')) {
          if (!done) toggle('scorecard');
          return;
        }
        if (e.code === 'KeyC' && (!freePlay || partner)) {
          toggle(partner ? 'scorecard' : 'challenges');
          return;
        }
        if (!watching && e.code === 'KeyB' && !done && !putt) {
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
        if (!panel && !done && !putt && e.code === 'KeyV') {
          changeGuide();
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
        else openMenu();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) begin();
        return;
      }
      if (putt) return;
      if (!ready && phase !== 'charge') return;
      if (e.code.startsWith('Arrow')) showAngles();
      switch (e.code) {
        case 'KeyA':
          tilt(-1);
          break;
        case 'KeyD':
          tilt(1);
          break;
        case 'KeyS':
          showAngles();
          update({ lean: 0 });
          break;
        case 'KeyQ':
          if (ready) resetAim();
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
      if (!menuOpen && e.code === 'Space') release();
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
      clearTimeout(angleTimer.current);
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
    pointer.current = { x: e.clientX, y: e.clientY, aim, pitch, drag: false };
  }
  function move(e) {
    const p = pointer.current;
    if (!p) return;
    const x = e.clientX - p.x,
      y = e.clientY - p.y;
    if (charge.current || (!p.drag && Math.hypot(x, y) < 5)) return;
    p.drag = true;
    showAngles();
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
        <kbd>{label}</kbd>
        <span className="compact">{dir < 0 ? '−' : '+'}</span>
      </button>
    );
  }
  const panelTitle = { challenges: 'Challenges', bag: 'Your bag', scorecard: 'Scorecard', course: 'Holes' }[
    panel
  ];
  const busy = phase !== 'ready' || computer || !!local?.pending;
  const charging = phase === 'charge';
  const released = !computer && phase === 'flight';
  const perfect = isPerfect(settings);
  const missedRelease = settings.late || settings.slip;
  return (
    <div
      className="flight-game"
      onPointerDownCapture={() => {
        if (!audio.current) fx();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Disc golf"
    >
      <div
        className="fairway"
        ref={host}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={clearPress}
        onLostPointerCapture={clearPress}
        onPointerCancel={clearPress}
      />
      <div ref={angles} className="release-angles" hidden={putt || (!ready && !charging)}>
        <span>Pitch <b>{pitch.toFixed(1)}°</b></span>
        <span>{angle === 0 ? 'Flat' : angle < 0 ? 'Hyzer' : 'Anhyzer'} <b>{Math.abs(angle)}°</b></span>
      </div>
      <div
        className="basket-pin"
        ref={pin}
        style={{ display: putt || computer || scene ? 'none' : undefined }}
      >
        {Math.round(distance(lie, hole))} m
      </div>
      {online && !done && (
        <div className="online-notice" role="status">
          {online.error || (!online.connected[local.turn] ? golfer.name + ' is reconnecting…'
            : watching ? 'Watching ' + golfer.name + ' · You play ' + lineup[online.seat].name
            : 'Your turn · ' + golfer.name)}
        </div>
      )}
      {entry.retry ? (
        <section className="summary invitation" role="status">
          <small>David</small>
          <h2>“{entry.retry}”</h2>
        </section>
      ) : invitation ? (
        <section className="summary invitation" role="dialog" aria-label="Play together">
          <small>
            {guest} · {holeLabel(hole, number)}
          </small>
          <h2>
            {invite === david
              ? 'Five holes, you and me? Holes 3–7. Trick shots encouraged!'
              : 'Mind if I join you for the rest of the round?'}
          </h2>
          <button onClick={() => answer('no')}>Keep playing solo</button>
          <button className="next" onClick={() => answer(invite === david ? 'yes' : 'hug')}>
            Yes, let’s play!
          </button>
        </section>
      ) : showResult ? (
        !panel && <MatchResult card={card} onContinue={continueMatch} onScores={() => toggle('scorecard')} />
      ) : ending || cinematic ? (
        <>
          {entry.moment?.line && !entry.moment.watched && (
            <section className="summary invitation" role="status">
              <small>{guest}</small>
              <h2>“{entry.moment.line}”</h2>
            </section>
          )}
          <button className="skip-ending" onClick={() => engine.current?.skipEnding()}>
            Skip
          </button>
        </>
      ) : (
        <>
          <header>
            <div className="hole-info">
              <button
                className="hole-label"
                disabled={busy}
                onClick={() => toggle(local ? 'scorecard' : 'course')}
                title={local ? 'Scorecard · C' : 'Holes · H'}
              >
                <span>
                  {holeLabel(hole, number)}{soloGolfer && <span style={{ color: soloGolfer.color }}> · {soloGolfer.name}</span>}
                  <small>
                    Par {hole.par} ·{' '}
                    {inTaby && !(computer ? partner.throws : throws)
                      ? hole.length
                      : Math.round(distance(computer ? otherLie : lie, hole))}{' '}
                    m ·{' '}
                    {computer
                      ? guest + '’s shot ' + (partner.throws + 1)
                      : done
                        ? finished
                          ? 'Finished'
                          : 'Retry'
                        : 'Shot ' + (throws + 1)}
                  </small>
                  <small className="wind-reading">
                    {windLabel(hole.wind, computer ? partnerAim : aim)}
                  </small>
                </span>
              </button>
              {local && !done && !panel && (
                <LocalStatus game={local} lineup={lineup} busy={busy} onScores={() => toggle('scorecard')} />
              )}
              {partner && !done && !panel && (
                <div className="match-status">
                  <div className="turn-score" role="status">
                    <strong>{computer ? guest + '’s turn' : 'Your turn'}</strong>
                    <span>
                      You {throws}
                      {holed(last) ? ' ✓' : ''} · {guest} {partner.throws}
                      {holed(partner.last) ? ' ✓' : ''}
                    </span>
                  </div>
                  <button
                    className="match-totals"
                    title="Scorecard · C"
                    disabled={busy}
                    onClick={() => toggle('scorecard')}
                  >
                    <span>
                      <kbd>C</kbd> Scorecard
                    </span>
                    <span>{totals}</span>
                  </button>
                </div>
              )}
            </div>
            <div className="tools">
              <button title="Map · M" aria-pressed={showMap} onClick={() => setShowMap(!showMap)}>
                <Icon name="map" />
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
              <button title="Menu · Esc" aria-haspopup="dialog" onClick={openMenu}>
                Menu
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
          {showMap && !done && !computer && (
            <MapView hole={hole} shot={shot} previous={last} lie={lie} aim={aim} show={preview && !putt} />
          )}
          {(!loaded || error) && (
            <div className="notice">
              {error ? 'Unable to load the course. Check WebGL 2 support and reload.' : 'Opening the course…'}
            </div>
          )}
          {((ready && putt) || (released && style === 'PUTT')) && (
            <PuttMeter golfer={golfer} meters={distance(lie, hole)} reading={reading} released={released} />
          )}
          {!done && !panel && !pending && (
            <footer>
              <div className="hands">
                {(ready || charging) && (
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
                )}
                {(ready || charging) && !putt && (
                  <button disabled={busy} onClick={changeStyle} title="Switch throwing style · F">
                    <span className="style-name">{isForehand(style) ? 'Forehand' : 'Backhand'}</span>
                    <span className="compact">{isForehand(style) ? 'FH' : 'BH'}</span>
                    <kbd>F</kbd>
                  </button>
                )}
                {!putt && (
                  <button
                    className="assist"
                    title={director ? 'Full flight path for this throw · 3 uses per round' : local ? guideLabel + ' · Fixed for everyone' : 'Flight preview · V'}
                    aria-label={guideName}
                    aria-keyshortcuts={canChangeGuide ? 'V' : undefined}
                    disabled={busy || !canChangeGuide}
                    aria-pressed={!!preview}
                    onClick={changeGuide}
                  >
                    <Icon name="eye" />
                    <span className="action-name">{guideLabel}</span>
                    {canChangeGuide && <kbd>V</kbd>}
                  </button>
                )}
              </div>
              <div className="shot-actions">
                {!local && (
                  <button
                    title={retryLabel + ' · R'}
                    aria-label={retryLabel}
                    aria-keyshortcuts="R"
                    disabled={!loaded || error || !canRetry}
                    onClick={retryThrow}
                  >
                    <Icon name="retry" />
                    <span className="action-name">{retryLabel}</span> <kbd>R</kbd>
                  </button>
                )}
              </div>
              {/* Reserve the throw controls' space so a touch release cannot also hit Restart. */}
              <div className="guides" style={{ visibility: ready || charging ? 'visible' : 'hidden' }}>
                {!putt && (
                  <div className="tilt">
                    {leanButton(-1, 'A')}
                    <span className="tilt-name">Tilt</span>
                    {leanButton(1, 'D')}
                  </div>
                )}
                {putt ? (
                  <button className="hold" title="Putt in the centre · Space" onClick={begin}>
                    Putt <kbd>Space</kbd>
                  </button>
                ) : (
                  <button
                    className="hold"
                    title="Drag to aim, hold Space, Esc to cancel"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      begin();
                    }}
                    onPointerUp={release}
                    onPointerCancel={cancel}
                  >
                    {charging ? 'Release' : <>Throw <kbd>Space</kbd><small>Hold</small></>}
                  </button>
                )}
              </div>
            </footer>
          )}
          {(charging || remoteCharge || (released && style !== 'PUTT' && !perfect && !missedRelease)) && (
            <div
              ref={powerMeter}
              className={released ? 'meter released' : settings.late ? 'meter overheld' : perfect ? 'meter in-window' : 'meter'}
              aria-valuetext={settings.late ? '100%, late release' : undefined}
              role="meter"
              aria-label="Throw power"
              aria-valuenow={Math.round(power)}
            >
              <strong>{Math.round(power)}%</strong>
              <small>{preview ? Math.round(shot.travel) + ' m' : charging && 'Release'}</small>
              <span className="power-track">
                <span style={{ width: power + '%' }} />
              </span>
            </div>
          )}
          {released && style !== 'PUTT' && missedRelease && (
            <div className="meter misrelease released" role="status">
              <strong>{settings.slip ? 'Slip' : 'Misrelease'}</strong>
            </div>
          )}
          {released && perfect && (
            <div className="meter perfect-release released" role="status">
              <strong>Perfect release!</strong>
              <small>+{settings.perfectBonus ?? perfectBonus}% power{settings.forest && ' · Extra glide'}</small>
            </div>
          )}
          {phase === 'landing' && (
            <div className="notice">
              {step &&
                (earned
                  ? '✓ ' + step.title + ' · '
                  : (step.feedback?.(landed) || 'Still needed · ' + step.title) + ' · ')}
              {landed.champLuck && 'Champ Luck · '}{landed.result} · {landed.travel.toFixed(1)} m
            </div>
          )}
          {pending && (
            <section className="summary" role="dialog" aria-label="David’s mulligan">
              <h2>David’s throw</h2>
              <p>{pending.result} · {Math.round(distance(pending.end, hole))} m left</p>
              {watching ? <p>Waiting for David’s decision…</p> : <>
                <button onClick={() => decideRetry(true)}>Mulligan · {mulliganLimit - local.used}/{mulliganLimit} <kbd>R</kbd></button>
                <button className="next" onClick={() => decideRetry(false)}>Keep throw <kbd>Enter</kbd></button>
              </>}
            </section>
          )}
          {local && done && !panel && (
            <div className="veil">
              <section className="inventory local-summary" role="dialog" aria-label="Local scores">
                <h2>{lastHole ? 'Round complete' : holeLabel(hole, number) + ' complete'}</h2>
                <LocalScores game={local} lineup={lineup} final={lastHole} />
                <button onClick={openMenu}>Menu</button>
                {online ? online.seat === 0 ? (
                  <button className="next" onClick={() => online.send('next')}>
                    {lastHole ? 'Play again' : 'Next hole'}
                  </button>
                ) : <p>Waiting for the host…</p> : lastHole ? (
                  <button className="next" onClick={() => {
                    setNumber(0);
                    setLocal(startLocal(lineup));
                    setLanded(null);
                  }}>Play again</button>
                ) : (
                  <button className="next" onClick={nextLocalHole}>Next hole <Icon name="arrow" /></button>
                )}
              </section>
            </div>
          )}
          {!local && done && !panel && (
            <section
              className={
                goodbye ? 'summary match-result' : hole.id === 8 || scene ? 'summary homecoming' : 'summary'
              }
            >
              <small>
                {partner ? (
                  'You ' + throws + ' · ' + guest + ' ' + partner.throws
                ) : (
                  <>
                    {freePlay ? throws : throws + ' / ' + limit}{' '}
                    {freePlay && throws === 1 ? 'throw' : 'throws'}
                  </>
                )}
              </small>
              <h2>
                {davidEnd
                  ? '“Thanks for the game!”'
                  : goodbye
                    ? 'Round complete'
                    : entry.answer === 'yes'
                      ? invite === david
                        ? 'Challenge accepted!'
                        : 'Together from here'
                      : freePlay
                        ? 'Hole complete'
                        : passed
                          ? number === holes.length - 1
                            ? 'Congratulations!'
                            : 'Challenge complete'
                          : step
                            ? 'Still needed · ' + step.title
                            : 'Throw limit reached'}
              </h2>
              {entry.answer === 'yes' && (
                <p>{invite === david ? 'You tee off first on hole 3.' : 'Tom tees off first on hole 9.'}</p>
              )}
              {partner && (
                <button className="match-totals" title="Scorecard · C" onClick={() => toggle('scorecard')}>
                  <span>
                    <kbd>C</kbd> Scorecard
                  </span>
                  <span>{totals}</span>
                </button>
              )}
              {davidEnd && <p>Next up · 8B solo</p>}
              {partner && !lastHole && !davidEnd && (
                <p>{nextStarter(entry) ? guest + ' tees off next.' : 'You tee off next.'}</p>
              )}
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
              <button disabled={!canRetry} className={!finished ? 'next' : ''} onClick={retryThrow}>
                <kbd>R</kbd> {retryLabel}
              </button>
              {finished && (
                <button className="next" onClick={() => select(nextHole, true, true)}>
                  {lastHole ? 'Play again' : 'Next hole'} <Icon name="arrow" />
                </button>
              )}
            </section>
          )}
        </>
      )}
      {menuOpen && (
        <RoundMenu
          online={online}
          hole={holeLabel(hole, number) + ' · ' + hole.name}
          onResume={() => setMenuOpen(false)}
          onLeave={onMenu}
        />
      )}
      {panel && (
        <div className="veil" onClick={() => toggle(panel)}>
          <section
            className={
              panel === 'scorecard'
                ? 'inventory score-panel'
                : panel === 'challenges'
                  ? 'inventory journal'
                  : 'inventory'
            }
            role="dialog"
            aria-label={panel === 'bag' ? 'Disc bag' : panelTitle}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{panelTitle}</h2>
              <button title="Close panel" onClick={() => toggle(panel)}>
                <Icon name="close" />
              </button>
            </div>
            {panel === 'scorecard' ? (
              <>
                {local ? <LocalScores game={local} lineup={lineup} par={hole.par} /> : <Scorecard card={card} current={hole} />}
                <details>
                  <summary>Course map</summary>
                  <CourseOverview hole={hole} />
                </details>
              </>
            ) : panel === 'challenges' ? (
              <>
                <div className="lesson">
                  <strong>
                    {holeLabel(hole, number)} · Finish in {limit} throws or fewer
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
                <button onClick={retryThrow}>
                  <kbd>R</kbd> {retryLabel}
                </button>
                <button onClick={() => toggle('challenges')}>Back to game</button>
              </>
            ) : panel === 'bag' ? (
              <>
                <p>{golfer ? golfer.name + '’s' : 'Your'} estimated carry on level ground, from 75% power to a perfect release</p>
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
                      <span className="disc-range">{ranges[i].join('–')} m</span>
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
                {!inTaby && (
                  <p>
                    {freePlay
                      ? 'All holes open · Any shot · Unlimited throws'
                      : completed + ' / ' + holes.length + ' holes completed'}
                  </p>
                )}
                <CourseOverview hole={hole} />
                <div className="holes">
                  {holes.map((h, i) => (
                    <button
                      key={h.id}
                      disabled={!freePlay && i > completed}
                      aria-current={number === i}
                      onClick={() => select(i, freePlay && round[i].history.at(-1)?.result === 'Chains!')}
                    >
                      <span>
                        <b>{holeLabel(h, i)}</b>
                        <small>
                          Par {h.par} · {Math.round(h.length)} m · {signed(h.elevation.at(-1))} m
                        </small>
                      </span>
                      {freePlay && bests[h.name] && <em>Best {bests[h.name]}</em>}
                      {!freePlay && <em>{i < completed ? '✓' : i > completed ? 'Locked' : '–'}</em>}
                    </button>
                  ))}
                </div>
                {inTaby && (
                  <p className="attribution">
                    Reconstructed layout · Adapted terrain © Lantmäteriet, Markhöjdmodell{' '}
                    <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
                      CC BY 4.0
                    </a>{' '}
                    ·{' '}
                    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
                      © OpenStreetMap contributors
                    </a>
                  </p>
                )}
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

function CourseOverview({hole}) {
  const paths = hole.courseMap;
  if (!paths) return null;
  const points = paths.flatMap(p => p.line);
  const x = points.map(p => p.x), y = points.map(p => p.y);
  const left = Math.min(...x), top = Math.min(...y);
  const w = Math.max(...x) - left, h = Math.max(...y) - top;
  const r = Math.max(w,h) / 42;
  return (
    <svg className="course-overview" role="img" aria-label="Course layout with all tees and baskets"
      viewBox={[left-r*2,top-r*2,w+4*r,h+4*r].join(' ')}>
      {paths.map(p => (
        <g key={p.id}>
          <polyline points={p.line.map(t => t.x+','+t.y).join(' ')} strokeWidth={r*0.56}
            stroke={hole.frame.id === p.id ? '#f2b44d' : '#689e7c'} fill="none" />
          <circle cx={p.basket.x} cy={p.basket.y} r={r*0.44} fill="#ffce6b" />
        </g>
      ))}
      {paths.filter(p => p.id !== '8A').map(p => (
        <g key={p.id} transform={'translate('+p.tee.x+','+p.tee.y+')'}>
          <circle r={r} fill="#18332d" stroke="white" strokeWidth={r/10}/>
          <text textAnchor="middle" fill="white" y={r*0.42} fontSize={r*1.2}>{p.id.replace('B','')}</text>
        </g>
      ))}
    </svg>
  );
}
