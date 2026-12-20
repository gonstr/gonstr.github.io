import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { golfers } from './localRound';
import { Picker } from './LocalPlay';
import { makeAtlas, playCourse } from './courseMap';
import terrain from './taby.bin';
import './OnlinePlay.css';

const server = process.env.REACT_APP_ROOM_SERVER ||
  (process.env.NODE_ENV === 'development' ? 'ws://127.0.0.1:8787' : '');
export const onlineEnabled = !!server;
export const invitationCode = () => new URLSearchParams(window.location.search).get('room')?.toUpperCase();
const validCode = (code) => /^[A-Z0-9]{8}$/.test(code);
const random = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => v.toString(16).padStart(2, '0')).join('');

function link(code) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  return url.href;
}

function seatToken(code) {
  const key = 'golf.seat.' + code;
  const fresh = random(16);
  try {
    const token = sessionStorage.getItem(key) || fresh;
    sessionStorage.setItem(key, token);
    return token;
  } catch {
    return fresh;
  }
}

export default function OnlinePlay({ Round, onMenu, bests, setBests }) {
  const initial = invitationCode() || '';
  const [code, setCode] = useState(initial);
  const [request, setRequest] = useState(() => validCode(initial) ? { code: initial } : null);
  const [creating, setCreating] = useState(false);
  function enter(course) {
    const id = course ? random(4).toUpperCase() : code;
    if (!validCode(id)) return;
    window.history.replaceState(window.history.state, '', link(id));
    setRequest({ code: id, course });
  }
  const leave = useCallback(() => {
    window.history.replaceState(window.history.state, '', link(null));
    onMenu();
  }, [onMenu]);
  useEffect(() => {
    if (request) return;
    function escape(e) {
      if (e.key === 'Escape') creating ? setCreating(false) : leave();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [request, creating, leave]);
  if (request) return <Room {...{ request, Round, leave, bests, setBests }} />;
  return (
    <div className="flight-game golf-menu" role="dialog" aria-label="Online multiplayer">
      <section className="golf-choices room-entry">
        <button className="menu-back" onClick={() => creating ? setCreating(false) : leave()}>
          ← {creating ? 'Online play' : 'Main menu'}
        </button>
        <h1>{creating ? 'Choose a course' : 'Online play'}</h1>
        {creating ? (
          <>
            <button className="golf-choice" onClick={() => enter('homeward')}>Homeward <small>9 holes</small></button>
            <button className="golf-choice" onClick={() => enter('taby')}>Täby Disc Golf <small>18 holes</small></button>
          </>
        ) : (
          <>
            <button className="golf-choice" onClick={() => setCreating(true)}>Create room <small>2–4 friends</small></button>
            <form onSubmit={(e) => { e.preventDefault(); enter(); }}>
              <label htmlFor="room-code">Join with a room code</label>
              <input id="room-code" placeholder="8 characters" maxLength={8} autoComplete="off" value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
              <button disabled={!validCode(code)}>Join →</button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}

const shift = (events) => events.slice(1);
function Room({ request, Round, leave, bests, setBests }) {
  const socket = useRef();
  const [seat, setSeat] = useState(null);
  const [connected, setConnected] = useState([]);
  const [events, setEvents] = useState([]);
  const [aim, setAim] = useState(null);
  const [status, setStatus] = useState('Connecting…');
  const [error, setError] = useState('');
  const [taby, setTaby] = useState(null);
  const [epoch, setEpoch] = useState(0);
  const [copied, setCopied] = useState(false);
  const room = events[0]?.room;
  const next = events[1];
  const revision = room?.revision;
  const playing = !!room?.game;
  const course = room?.course;
  const picks = room?.picks.join(',');
  const lineup = useMemo(() => playing ? picks.split(',').map((id) => golfers[id]) : null, [picks, playing]);
  const send = useCallback((type, data = {}) => {
    const ws = socket.current;
    if (ws?.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify({ type, revision, ...data }));
    return true;
  }, [revision]);
  const finish = useCallback(() => setEvents(shift), []);
  // Each client finishes watching the current shot before applying its score.
  useEffect(() => {
    if (next && !next.flight) finish();
  }, [next, finish]);
  useEffect(() => {
    if (course !== 'taby') return;
    const abort = new AbortController();
    fetch(terrain, { signal: abort.signal }).then((r) => r.arrayBuffer()).then((buffer) => {
      if (!abort.signal.aborted) setTaby(playCourse(makeAtlas('taby', new Uint16Array(buffer))).slice(0, 18));
    }).catch(() => { if (!abort.signal.aborted) setError('Could not load Täby. Refresh to retry.'); });
    return () => abort.abort();
  }, [course]);
  useEffect(() => {
    let closed = false, timeout, everJoined = false;
    const token = seatToken(request.code);
    function connect() {
      const ws = new WebSocket(server + '/rooms/' + request.code);
      socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({
        type: 'join', token, create: !!request.course && !everJoined, course: request.course,
      }));
      ws.onmessage = (event) => {
        if (closed) return;
        const m = JSON.parse(event.data);
        if (m.error) {
          setError(m.error);
          setStatus('');
          if (everJoined) setEpoch((v) => v + 1);
        } else if (m.connected) setConnected(m.connected);
        else if (m.aim) setAim(m);
        else if (m.welcome != null || m.sync) {
          everJoined = true;
          setSeat((s) => m.welcome ?? s);
          setEvents([m]);
          setAim(null);
          setEpoch((v) => v + 1);
          setStatus('');
          setError('');
        } else if (m.room) {
          setError('');
          setEvents((list) => [...list, m]);
        }
      };
      ws.onclose = (event) => {
        if (closed) return;
        if (event.code === 4001 || event.code === 4002) {
          setEvents([]);
          setError(event.reason);
          setStatus('');
          return;
        }
        setStatus('Reconnecting…');
        timeout = setTimeout(connect, 1800);
      };
    }
    connect();
    return () => {
      closed = true;
      clearTimeout(timeout);
      socket.current?.close();
    };
  }, [request]);
  useEffect(() => {
    if (playing && !status) return;
    const back = (e) => { if (e.key === 'Escape') leave(); };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [playing, status, leave]);
  if (status || !room || (playing && course === 'taby' && !taby)) return (
    <div className="flight-game golf-menu"><section className="golf-choices">
      <h2 role="status">{error || status || 'Opening Täby…'}</h2>
      <button className="golf-choice" onClick={leave}>Main menu</button>
    </section></div>
  );
  if (playing) {
    const online = {
      room, seat, send, finish, connected, error, code: request.code,
      flight: next?.flight, aim: aim?.revision === revision ? aim : null,
    };
    return <Round key={epoch + '-' + room.number} onMenu={leave} saved={{ mode: course === 'taby' ? 'taby' : 'free' }}
      {...{ online, taby, bests, setBests, lineup }} />;
  }
  const canStart = room.picks.length >= 2 && room.picks.every((v, i) => v !== null && connected[i]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link(request.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch { setError('Copy the address bar or share the room code.'); }
  }
  const banner = (
    <div className="room-banner">
      <strong>Room {request.code}</strong>
      <button onClick={copy}>{copied ? 'Link copied' : 'Copy invite link'}</button>
      {error && <span role="alert">{error}</span>}
    </div>
  );
  const footer = (
    <div className="local-start room-players">
      <span>{room.picks.map((pick, i) => (
        <span key={i}>P{i + 1} {golfers[pick]?.name || 'Choosing…'}{i === seat && ' (you)'}
          {!connected[i] && (seat === 0 && i > 0 ?
            <button onClick={() => send('remove', { seat: i })}>Remove offline player</button> : ' · Offline')}
        </span>
      ))}</span>
      {seat === 0 ? <button disabled={!canStart} onClick={() => send('start')}>Start round →</button>
        : <span>Waiting for host</span>}
    </div>
  );
  return <Picker onBack={leave} course={course === 'taby' ? 'Täby Disc Golf' : 'Homeward'}
    lobby={{ banner, footer, preview: room.preview !== false, setPreview: (preview) => send('guide', { preview }),
      picks: room.picks, seat, pick: (pick) => send('pick', { pick }) }} />;
}
