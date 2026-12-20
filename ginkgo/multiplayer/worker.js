import { DurableObject } from 'cloudflare:workers';
import { STYLES } from '../src/flightPath';
import { holes, bag, distance } from '../src/course';
import { tabyTargets } from '../src/taby';
import { golfers, startLocal, recordLocal, takeMulligan, advanceLocal } from '../src/localRound';

import { courseTargets } from '../src/courseFrames';
import homeward from '../src/courseEdits/homeward.json';
import taby from '../src/courseEdits/taby.json';

const courses = { homeward: courseTargets(holes,homeward), taby: courseTargets(tabyTargets(true),taby) };
const day = 86400000;
const finite = (v, limit = 2000) => Number.isFinite(v) && Math.abs(v) <= limit;
const position = (p) => p && finite(p.x) && finite(p.z);
const send = (ws, data) => {
  if (ws.readyState === 1) ws.send(JSON.stringify(data));
};
const fail = (ws, error) => send(ws, { error });
const tokenOf = (ws) => ws.deserializeAttachment()?.token;
function validPlan(s) {
  return s && (s.style === 'PUTT' || STYLES.includes(s.style)) &&
    Number.isInteger(s.disc) && s.disc >= 0 && s.disc < bag.length &&
    finite(s.aim, 100000) && finite(s.lean, 50) && finite(s.pitch, 60) &&
    finite(s.power, 100) && s.power >= 0 && (!s.straddle || (position(s.straddle) && finite(s.straddle.side, 1)));
}

// Clients simulate the flight once. Only keep a small trace for the overhead map.
function landing(recording, turn, player, hole) {
  const shot = recording?.shot;
  if (!shot || !validPlan(shot.settings) || shot.settings.player !== turn ||
      !Array.isArray(shot.points) || shot.points.length < 2 || shot.points.length > 1450 ||
      !shot.points.every((p) => position(p) && finite(p.y) && finite(p.bank, 180) &&
        (!p.rotation || ['x','y','z','w'].every((k) => finite(p.rotation[k], 2)))) ||
      !Array.isArray(recording.sounds) || recording.sounds.length > 512 ||
      !recording.sounds.every((s) => typeof s?.event === 'string' && finite(s.step)) ||
      !position(shot.end) || !finite(shot.travel) || typeof shot.result !== 'string' ||
      shot.result.length > 48 || distance(shot.points[0], player.lie) > 15 ||
      (shot.result === 'Chains!' && distance(shot.end, hole) > 1.5)) return null;
  const { result, end, settings, points, travel } = shot;
  return {
    result, travel, end: { x: end.x, z: end.z },
    settings: { player: turn, disc: settings.disc, style: settings.style,
      ...(settings.directorsView === true && { directorsView: true }) },
    points: points.filter((_, i) => i % 12 === 0).map(({ x, z }) => ({ x, z })),
  };
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return Response.json({ ok: true });
    const code = url.pathname.match(/^\/rooms\/([A-Z0-9]{8})$/)?.[1];
    if (!code || request.headers.get('Upgrade') !== 'websocket') return new Response('Room link required', { status: 400 });
    const origin = request.headers.get('Origin');
    if (!['https://gonstr.github.io', 'http://127.0.0.1:3000', 'http://localhost:3000'].includes(origin))
      return new Response('Unknown game origin', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class GolfRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.room = await ctx.storage.get('room');
    });
  }
  fetch() {
    if (this.ctx.getWebSockets().length >= 12) return new Response('Room full', { status: 429 });
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  online(token, except) {
    return this.ctx.getWebSockets().some((s) => s !== except && s.readyState === 1 && tokenOf(s) === token);
  }
  broadcast(data, except) {
    const json = JSON.stringify(data);
    for (const s of this.ctx.getWebSockets()) {
      if (s !== except && s.readyState === 1 && tokenOf(s)) s.send(json);
    }
  }
  view() {
    const { course, seats, game, revision, number } = this.room;
    return { course, preview: this.room.preview !== false, picks: seats.map((s) => s.pick), game, revision, number };
  }
  presence(except) {
    if (!this.room) return;
    this.broadcast({ connected: this.room.seats.map((p) => this.online(p.token, except)) }, except);
  }
  save() {
    this.ctx.storage.put('room', this.room);
    this.ctx.storage.setAlarm(Date.now() + day);
  }
  join(ws, msg) {
    if (tokenOf(ws) || !/^[a-f0-9]{32}$/.test(msg.token) || typeof msg.token !== 'string') return fail(ws, 'Invalid player.');
    const { token, course } = msg;
    if (!this.room) {
      if (!msg.create || !Object.hasOwn(courses, course)) return fail(ws, 'Room not found. Check the code.');
      this.room = { course, preview: false, seats: [], game: null, revision: 0, number: 0 };
    }
    const { seats, game } = this.room;
    let seat = seats.findIndex((s) => s.token === token);
    if (seat < 0) {
      if (msg.create && seats.length) return fail(ws, 'Code already in use. Create another room.');
      if (game) return fail(ws, 'This round has already started.');
      if (seats.length >= 4) return fail(ws, 'The room is full.');
      seat = seats.length;
      seats.push({ token, pick: null });
      this.save();
    }
    for (const other of this.ctx.getWebSockets()) {
      if (tokenOf(other) === token) {
        other.serializeAttachment(null);
        other.close(4001, 'Opened in another tab');
      }
    }
    ws.serializeAttachment({ token });
    send(ws, { welcome: seat, room: this.view() });
    if (!game) this.broadcast({ room: this.view() }, ws);
    this.presence();
  }
  webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 550000) return ws.close(1009, 'Message too large');
    let m;
    try { m = JSON.parse(raw); } catch { return fail(ws, 'Unreadable message.'); }
    if (m?.type === 'join') return this.join(ws, m);
    const r = this.room;
    const seat = r?.seats.findIndex((s) => s.token === tokenOf(ws));
    if (!r || !(seat >= 0) || !m) return fail(ws, 'Join the room first.');
    const lineup = r.seats.map((p) => golfers[p.pick]);
    const g = r.game;
    if (!g) {
      if (m.type === 'pick') {
        if (!Number.isInteger(m.pick) || !golfers[m.pick] || r.seats.some((s) => s.pick === m.pick))
          return fail(ws, 'Choose an available golfer.');
        r.seats[seat].pick = m.pick;
      } else if (m.type === 'guide' && seat === 0 && typeof m.preview === 'boolean') {
        r.preview = m.preview;
      } else if (m.type === 'start' && seat === 0) {
        if (lineup.length < 2 || lineup.some((p) => !p) || r.seats.some((p) => !this.online(p.token)))
          return fail(ws, 'Wait for everyone to join and choose a golfer.');
        r.game = startLocal(lineup);
      } else if (m.type === 'remove' && seat === 0 && Number.isInteger(m.seat) && m.seat > 0 &&
                 r.seats[m.seat] && !this.online(r.seats[m.seat].token)) {
        r.seats.splice(m.seat, 1);
        for (const s of this.ctx.getWebSockets()) {
          const i = r.seats.findIndex((p) => p.token === tokenOf(s));
          if (i >= 0) send(s, { welcome: i, room: this.view() });
        }
      } else return fail(ws, 'Only the host can start the round.');
    } else {
      if (m.revision !== r.revision) {
        if (m.type !== 'aim') send(ws, { sync: true, room: this.view() });
        return;
      }
      const course = courses[r.course];
      const hole = course[r.number];
      if (g.complete && seat === 0 && m.type === 'next') {
        if (r.number === course.length - 1) {
          r.number = 0;
          r.game = startLocal(lineup);
        } else {
          r.number++;
          r.game = advanceLocal(g);
        }
      } else if (seat !== g.turn || g.complete) return fail(ws, 'Wait for your turn.');
      else if (g.pending && ['keep', 'retry'].includes(m.type)) {
        r.game = m.type === 'retry' ? takeMulligan(g) : recordLocal(g, lineup, hole, g.pending);
      } else if (!g.pending && m.type === 'aim') {
        if (raw.length <= 1500 && validPlan(m.plan) && m.plan.player === seat)
          this.broadcast({ aim: m.plan, charging: !!m.charging, revision: r.revision }, ws);
        return;
      } else if (!g.pending && m.type === 'throw') {
        const result = landing(m.flight, seat, g.players[seat], hole);
        if (!result) return fail(ws, 'Could not record this throw. Please try again.');
        r.game = recordLocal(g, lineup, hole, result);
      } else return fail(ws, 'That move is unavailable.');
    }
    r.revision++;
    this.save();
    this.broadcast({ room: this.view(), flight: m.type === 'throw' ? m.flight : undefined });
    if (!g) this.presence();
  }
  webSocketClose(ws, code, reason) {
    this.presence(ws);
    ws.close(1000, 'Disconnected');
  }
  async alarm() {
    this.room = null;
    for (const ws of this.ctx.getWebSockets()) ws.close(4002, 'Room expired');
    await this.ctx.storage.deleteAll();
  }
}
