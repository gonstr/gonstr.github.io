import { test } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { randomBytes } from 'node:crypto';

const endpoint = process.env.ROOM_URL || 'ws://127.0.0.1:8787';
const token = () => randomBytes(16).toString('hex');
const code = () => token().slice(0, 8).toUpperCase();
async function join(t, id, create, key = token(), course = 'homeward') {
  const ws = new WebSocket(endpoint + '/rooms/' + id, { origin: 'http://127.0.0.1:3000' });
  t.after(() => ws.close());
  const messages = [];
  const send = (type, data = {}) => ws.send(JSON.stringify({ type, ...data }));
  ws.on('message', (data) => messages.push(JSON.parse(data)));
  async function wait(predicate) {
    for (let i = 0; i < 250; i++) {
      const at = messages.findIndex(predicate);
      if (at >= 0) return messages.splice(at, 1)[0];
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw Error('Timed out waiting for ' + predicate + ' ' + JSON.stringify(messages.map(Object.keys)));
  }
  await new Promise((resolve, reject) => { ws.once('open', resolve); ws.once('error', reject); });
  send('join', { token: key, create, course });
  const hello = await wait((m) => m.welcome != null || m.error);
  return { ws, key, send, wait, hello };
}

const plan = { player: 0, disc: 6, aim: 0, pitch: 10, power: 89, lean: 0, style: 'RHBH' };
function flight(player, z, result = 'Fairway') {
  const end = { x: 0, y: 1, z, bank: 0 };
  return { sounds: [], shot: { settings: { ...plan, player }, result, end, travel: z,
    points: [{ ...end, z: 0 }, end] } };
}
test('two players, private seats, live aim, shot replay, turn ownership and reconnect', async (t) => {
  const id = code();
  const a = await join(t, id, true);
  assert.equal(a.hello.welcome, 0);
  const b = await join(t, id, false);
  assert.equal(b.hello.welcome, 1);
  assert.equal(b.hello.room.preview, false);
  b.send('guide', { preview: true });
  assert.match((await b.wait((m) => m.error)).error, /host/);
  a.send('guide', { preview: true });
  await b.wait((m) => m.room?.preview === true);
  a.send('pick', { pick: 3 });
  await b.wait((m) => m.room?.picks[0] === 3);
  b.send('pick', { pick: 3 });
  assert.match((await b.wait((m) => m.error)).error, /available/);
  b.send('pick', { pick: 0 });
  await a.wait((m) => m.room?.picks[1] === 0);
  a.send('start');
  const started = (await b.wait((m) => m.room?.game)).room;
  const revision = started.revision;
  assert.equal(started.preview, true);
  a.send('guide', { revision, preview: false });
  assert.match((await a.wait((m) => m.error)).error, /unavailable/);
  b.send('throw', { revision, flight: flight(1, 40) });
  assert.match((await b.wait((m) => m.error)).error, /turn/);
  a.send('aim', { revision, plan, charging: true });
  const sample = await b.wait((m) => m.aim);
  assert.deepEqual(sample.aim, plan);
  assert.equal(sample.charging, true);
  a.send('throw', { revision, flight: flight(0, 60) });
  const event = await b.wait((m) => m.flight);
  assert.deepEqual(event.flight, flight(0, 60));
  assert.equal(event.room.game.turn, 1);
  a.send('throw', { revision, flight: flight(0, 60) });
  assert.equal((await a.wait((m) => m.sync)).room.game.players[0].shots, 1);
  const backhand = { ...plan, player: 1, style: 'LHBH' };
  b.send('aim', { revision: revision + 1, plan: backhand, charging: false });
  assert.deepEqual((await a.wait((m) => m.aim?.player === 1)).aim, backhand);
  const forehand = flight(1, 30);
  forehand.shot.settings.style = 'LHFH';
  b.send('throw', { revision: revision + 1, flight: forehand });
  await a.wait((m) => m.room?.game?.pending);
  b.send('retry', { revision: revision + 2 });
  await a.wait((m) => m.room?.game?.used);
  b.ws.close();
  await a.wait((m) => m.connected?.length === 2 && !m.connected[1]);
  const resumed = await join(t, id, false, b.key);
  assert.equal(resumed.hello.welcome, 1);
  assert.equal(resumed.hello.room.preview, true);
  assert.equal(resumed.hello.room.game.players[1].shots, 0);
  assert.equal(resumed.hello.room.game.players[0].lie.z, 60);
  assert.ok((await join(t, id, false)).hello.error);
});
test('four players complete a hole, only host can advance', async (t) => {
  const id = code();
  const clients = [];
  for (let i = 0; i < 4; i++) {
    const c = await join(t, id, !i);
    clients.push(c);
    c.send('pick', { pick: i });
    await c.wait((m) => m.room?.picks[i] === i);
  }
  assert.match((await join(t, id, false)).hello.error, /full/);
  const [host] = clients;
  host.send('start');
  let { room } = await host.wait((m) => m.room?.game);
  for (const [i,c] of clients.entries()) {
    c.send('throw', { revision: room.revision, flight: flight(i, 82, 'Chains!') });
    room = (await host.wait((m) => m.flight)).room;
  }
  assert.deepEqual(room.game.rows[0].scores, [1,1,1,1]);
  clients[1].send('next', { revision: room.revision });
  await clients[1].wait((m) => m.error);
  host.send('next', { revision: room.revision });
  assert.equal((await host.wait((m) => m.room?.number === 1)).room.game.turn, 0);
});

test('Kevin’s view use survives reconnect without changing the room guide', async t => {
  const id = code();
  const a = await join(t, id, true);
  const b = await join(t, id, false);
  a.send('pick', { pick: 4 });
  await b.wait(m => m.room?.picks[0] === 4);
  b.send('pick', { pick: 0 });
  await a.wait(m => m.room?.picks[1] === 0);
  a.send('start');
  const { room } = await a.wait(m => m.room?.game);
  const shot = flight(0, 45);
  shot.shot.settings.directorsView = true;
  a.send('throw', { revision: room.revision, flight: shot });
  await b.wait(m => m.flight);
  a.ws.close();
  await b.wait(m => m.connected?.length === 2 && !m.connected[0]);
  const resumed = await join(t, id, false, a.key);
  assert.equal(resumed.hello.room.game.viewsUsed, 1);
  assert.equal(resumed.hello.room.preview, false);
});
