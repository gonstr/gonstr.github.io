import { isForehand, releaseAngle, switchStyle } from '../src/flightPath';
import { windLabel, withWind } from '../src/wind';
import { renderFairway } from '../src/fairway';
import { loadPhysics } from '../src/physics';
import { woodsAudio } from '../src/woodsAudio';
import { buildTaby } from '../src/taby';
import {
  bag,
  chargePower,
  missSeverity,
  isPerfect,
  perfectBonus,
  clamp,
  distance,
  ground,
  center,
  width,
  simulate,
  timedPutt,
  randomStream,
} from '../src/course';
import { playerCharge, playerRelease, viewLimit } from '../src/localRound';
import { players, portraits } from './cast';
import {
  mulliganLimit,
  canRetry,
  earlyTreeHit,
  ids,
  choices,
  seatPlayer,
  roster,
  newHole,
  totals,
  relative,
  playerStance,
  botShot,
  next,
  useRetry,
  meter,
} from './round';
import terrain from '../src/taby.bin';

const $ = (id) => document.getElementById(id);
const name = (i) => roster[i].name;
const storage = 'sunday-three.v1';
let choice = 1,
  human,
  engine,
  holes,
  h,
  plan,
  card = [],
  turn,
  order,
  scores,
  used = 0,
  lastMiss,
  replayQueued = false,
  landingTimer,
  projectedDistance,
  disc = 6;
let audio,
  phase = 'lobby',
  opened = false,
  pressed,
  drag,
  startTime,
  dot,
  pending,
  celebrated,
  director = false,
  viewsUsed = 0,
  preview = true;
const player = () => scores[turn];
const mine = () => human === turn;
const putt = () => plan.style === 'PUTT';
const ready = () => phase === 'ready' && !opened;
const sound = (event) => audio?.play(event);
const meters = (d) => Math.round(d) + ' m';
const terrainView = $('map').getContext('2d');
$('bonus').textContent = '+' + perfectBonus + '% power';
$('loop').setAttribute(
  'points',
  Array.from({ length: 121 }, (_, i) => {
    const phase = (i * Math.PI) / 60;
    return [-100 * Math.cos(phase), -33 * Math.sin(2 * phase)].join(',');
  }).join(' '),
);
const panel = $('overlay').firstChild;
function say(line) {
  $('notice').hidden = !line;
  $('notice').textContent = line || '';
}
function button(label, fn, primary = false) {
  const b = document.createElement('button');
  b.textContent = label;
  b.onclick = fn;
  if (primary) b.className = 'primary';
  return b;
}
function modal(title, body, buttons, canClose = false, final = false) {
  opened = canClose ? 'menu' : 'dialog';
  pressed = drag = null;
  $('overlay').hidden = false;
  $('overlay').classList.toggle('final', final);
  panel.innerHTML = '<h2>' + title + '</h2>' + body + '<div class="buttons"></div>';
  panel.lastChild.append(...buttons);
}
function close() {
  opened = false;
  $('overlay').hidden = true;
  if (phase === 'ready') {
    startTime = performance.now();
    dot = undefined;
  }
}
function setup() {
  const imgs = portraits();
  const rng = randomStream(12);
  let trees = '';
  for (let j = 0; j < 3; j++) {
    const fill = ['#386558', '#224d43', '#0d302d'][j];
    let ridge = 'M -60 600';
    for (let x = -50; x < 1460; x += 12 + rng() * 19) {
      const scale = (0.45 + rng() * 0.77) * (1 + j * 0.17);
      const y = 122 + j * 100 + Math.sin(x * 0.007 + j) * 36 + 110 * Math.sin((Math.PI * x) / 1400);
      ridge += ' L ' + x + ' ' + (y + 152 * scale);
      trees +=
        '<use href="#fir" fill="' +
        fill +
        '" transform="translate(' +
        x +
        ' ' +
        y +
        ') scale(' +
        scale +
        ')"/>';
    }
    trees += '<path fill="' + fill + '" d="' + ridge + ' L 1460 600Z"/>';
  }
  $('trees').insertAdjacentHTML('beforeend', trees);
  choices.forEach((r, i) => {
    const b = button('', () => select(i));
    b.className = 'card';
    b.style.setProperty('--tone', r.color);
    const stat = (title, value) => '<div class="stat">' + title + '<b>' + value + '</b></div>';
    b.innerHTML =
      '<div class="art"><img alt="" src="' +
      imgs[i] +
      '"></div><div class="inset"><div class="name">' +
      r.name +
      '</div><small>' +
      r.title +
      (i === 0 ? ' · ' + mulliganLimit + ' mulligans' : '') +
      '</small>' +
      stat('Power', r.power + '%') +
      stat('Consistency', r.consistency + '%') +
      stat('Putting', ['Good', 'Excellent', 'Good', 'Elite', 'Best'][i]) +
      '</div>';
    $('cards').append(b);
  });
  select(choice);
  try {
    const saved = JSON.parse(localStorage.getItem(storage));
    if (saved && choices[saved.human] && saved.card.length < 18) {
      $('resume').hidden = false;
      $('resume').textContent = 'Resume ' + choices[saved.human].name + ' · Hole ' + (saved.card.length + 1);
      $('resume').onclick = () => start(saved);
    }
  } catch {}
}
function select(i) {
  choice = i;
  choices.forEach((_, j) => $('cards').children[j].setAttribute('aria-pressed', j === i));
  $('guideChoice').hidden = !choices[i].directorsView;
  $('tag').textContent = choices[i].perks.join(' · ');
  $('start').textContent = 'Play as ' + choices[i].name + '   →';
}
async function init() {
  setup();
  await loadPhysics();
  const bytes = Uint8Array.from(atob(terrain.split(',')[1]), (c) => c.charCodeAt(0));
  holes = buildTaby(new Uint16Array(bytes.buffer)).slice(0, 18).map(withWind);
  $('start').disabled = false;
  $('start').onclick = () => start();
}
function save() {
  try {
    if (card.length === 18) localStorage.removeItem(storage);
    else localStorage.setItem(storage, JSON.stringify({ human: choice, card, order, used, disc, director, viewsUsed }));
  } catch {}
}
function start(saved) {
  if (!holes || phase !== 'lobby') return;
  if (saved) {
    ({ human: choice, card, order, disc } = saved);
    used = Number(saved.used || 0); // Older rounds stored a boolean.
    viewsUsed = saved.viewsUsed ?? 0;
  }
  human = seatPlayer(choice);
  director = !!roster[human].directorsView && (saved ? !!saved.director : $('shortGuide').checked);
  preview = !director;
  if (!saved) order = [human, ...ids.filter((i) => i !== human)];
  try {
    audio = woodsAudio();
    audio.resume();
  } catch {}
  $('lobby').hidden = true;
  $('game').hidden = false;
  openHole();
}
function openHole() {
  close();
  engine?.dispose();
  scores = newHole();
  lastMiss = undefined;
  replayQueued = false;
  celebrated = false;
  h = holes[card.length];
  engine = renderFairway($('world'), $('pin'), h, landed, { players, onSettled: advance });
  save();
  advance();
}
function advance() {
  close();
  say();
  if (replayQueued) {
    turn = human;
    Object.assign(player(), { lie: lastMiss.lie, shots: lastMiss.shots });
    if (lastMiss.plan.style !== 'PUTT') disc = lastMiss.plan.disc;
    plan = lastMiss.plan.style === 'PUTT' ? playerStance(human, h, player().lie) : lastMiss.plan;
    lastMiss = undefined;
    replayQueued = false;
    say('Same lie · Mulligan used');
  } else {
    turn = next(order, scores, h);
    if (turn === undefined) return complete();
    const p = player();
    plan = mine() ? playerStance(human, h, p.lie) : botShot(turn, h, p);
    if (mine() && !putt()) plan.disc = disc;
  }
  phase = mine() ? 'ready' : 'watch';
  startTime = performance.now();
  dot = undefined;
  pressed = drag = null;
  aim();
  hud();
}
function mulligansLeft() {
  const n = mulliganLimit - used;
  return n + (n === 1 ? ' mulligan left' : ' mulligans left');
}
function hud() {
  const p = player(),
    d = distance(h, p.lie),
    total = totals(card);
  $('pin').textContent = meters(d);
  const rise = Math.round(ground(h, h.x, h.z) - ground(h, p.lie.x, p.lie.z));
  $('status').innerHTML =
    `<h2>Hole ${card.length + 1}/${holes.length}</h2><p>Par ` +
    h.par +
    ' · ' +
    meters(d) +
    ' · ' +
    (rise > 0 ? '+' : '') +
    rise +
    ' m elevation</p><p id="wind">' + windLabel(h.wind, plan.aim) + '</p>' +
    scores
      .map(
        (s, i) =>
          '<div class="row ' +
          (turn === i ? 'on' : '') +
          '"><strong>' +
          name(i) +
          (human === i ? ' · You' : '') +
          '</strong><span>' +
          (s.done ? '✓ ' : '') +
          s.shots +
          '</span><b>' +
          relative(total[i]) +
          '</b></div>',
      )
      .join('');
  updateMulligan();
  $('bag').disabled = !mine() || putt();
  $('guide').hidden = !mine() || putt();
  hint();
}
function updateMulligan() {
  if (human !== 0) return;
  $('status').querySelector('.mulligan')?.remove();
  const available = !replayQueued && lastMiss && used < mulliganLimit;
  const indicator = available ? button('↻ Rethrow · M', requestReplay) : document.createElement('div');
  indicator.className = 'mulligan';
  if (available) {
    indicator.title = 'Use a mulligan to replay your last throw without a penalty';
    indicator.innerHTML += '<span>' + mulligansLeft() + '</span>';
  } else if (replayQueued || used >= mulliganLimit) {
    indicator.classList.add('spent');
    indicator.textContent = replayQueued ? 'Rethrow queued' : mulligansLeft();
  } else {
    indicator.innerHTML = '↻ ' + mulligansLeft() + '<span>M after a miss</span>';
  }
  $('status').append(indicator);
}
function requestReplay() {
  if (!lastMiss || replayQueued || used >= mulliganLimit || opened || pressed || drag) return;
  replayQueued = true;
  used++;
  save();
  if (mine()) {
    clearTimeout(landingTimer);
    $('meter').hidden = true;
    advance();
  } else updateMulligan();
}
function hint() {
  const el = $('hint');
  if (!mine() || phase === 'flight') {
    el.innerHTML =
      '<strong>' + name(turn) + ' · ' + bag[plan.disc].name + ' · Shot ' + (player().shots + 1) + '</strong>';
    el.append(button('Skip · Space', skip));
    return;
  }
  if (putt()) {
    el.innerHTML =
      '<strong>Click when the dot crosses the centre</strong><p>Space also works · ' +
      meters(distance(player().lie, h)) +
      ' putt</p>';
    return;
  }
  const bank = plan.lean === 0 ? 'Flat' : Math.abs(plan.lean) + '° ' + (releaseAngle(plan) < 0 ? 'hyzer' : 'anhyzer');
  el.innerHTML =
    '<strong><i class="disc" style="--disc:' +
    bag[disc].color +
    '"></i>' +
    bag[disc].name +
    ' · ' +
    (isForehand(plan.style) ? 'Forehand' : 'Backhand') +
    ' · ' +
    bank +
    ' · Pitch ' +
    plan.pitch.toFixed(1) +
    '°</strong>' +
    (director ? '<p>Director’s Cut · ' + (preview ? 'On' : (viewsUsed < viewLimit ? 'V · ' : '') + (viewLimit - viewsUsed) + '/' + viewLimit) + '</p>' : '') +
    '<p>Drag to aim &nbsp; A / D lean &nbsp; F switch &nbsp; B bag &nbsp; Hold Space, release to throw</p>';
}
function aim(settings = plan) {
  if ($('wind')) $('wind').textContent = windLabel(h.wind, settings.aim);
  const lie = player().lie;
  const path = simulate(h, settings, lie);
  engine.configure(settings, path, mine() && !putt() && (preview || (director && 'short')), lie, !mine(), false);
  engine.charging(settings === plan ? 0 : settings.power / 100);
  const ctx = terrainView;
  const mid = (Math.min(...h.line) + Math.max(...h.line)) / 2;
  const scale = Math.min(312 / h.z, 240 / (Math.max(...h.line) - Math.min(...h.line) + 34));
  const pos = (p) => [144 + (p.x - mid) * scale, 344 - p.z * scale];
  ctx.clearRect(0, 0, 288, 376);
  ctx.beginPath();
  for (const side of [-1, 1])
    for (let k = 0; k <= 70; k++) {
      const z = (h.z * (side < 0 ? k : 70 - k)) / 70;
      ctx.lineTo(...pos({ x: center(h, z) + side * width(h, z), z }));
    }
  ctx.fillStyle = '#698e58';
  ctx.fill();
  function spot(p, c, r) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(...pos(p), r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of h.trees) spot(t, '#335846', 4);
  if (mine() && preview) {
    ctx.strokeStyle = '#fffbd6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const p of path.points) ctx.lineTo(...pos(p));
    ctx.stroke();
  }
  spot(h, '#ffb547', 9);
  spot(h, '#213230', 4);
  scores.forEach((s, i) => {
    if (!s.done) spot(s.lie, roster[i].color, 7);
  });
  spot(lie, 'white', 6);
  return path.travel;
}
function launch(s) {
  if (mine() && director && preview) {
    preview = false;
    viewsUsed++;
    save();
  }
  if (mine() && lastMiss) {
    lastMiss = undefined;
    updateMulligan();
  }
  plan = s;
  phase = 'flight';
  pressed = drag = null;
  $('guide').hidden = true;
  const path = simulate(h, s, player().lie);
  projectedDistance = path.travel;
  if (!mine()) $('meter').hidden = true;
  else if (s.style === 'PUTT') showMeter('putting', true);
  else if (isPerfect(s)) showMeter('perfect', true);
  else if (s.late || s.slip) {
    $('miss').querySelector('strong').textContent = s.slip ? 'Slip' : 'Misrelease';
    showMeter('miss', true);
  }
  else displayPower(s, path.travel, true);
  engine.configure(s, path, false, player().lie, !mine(), false);
  engine.launch(sound);
  hint();
}
function skip() {
  if (opened) return;
  if (phase === 'watch') {
    engine.charging(0.72);
    launch(plan);
  }
  if (phase === 'flight') engine.finishFlight();
  if (phase === 'celebrate') engine.skipEnding();
}
function landed(result) {
  phase = 'landing';
  pending = result;
  const holed = result.result === 'Chains!';
  const quips = [
    '“I was aiming for the gap next to that.”',
    '“Still inside the circle. Around the tree.”',
    '“Good news. I know where it is.”',
  ];
  const comment = result.champLuck
    ? ' · Champ Luck'
    : result.tree
      ? result.travel < 12
        ? ' · ' + quips[turn]
        : ' · Tree hit'
      : result.result === 'Chain out'
        ? ' · Chain out'
        : '';
  say(
    name(turn) +
      ' · ' +
      (holed
        ? player().shots === 0
          ? 'Ace!'
          : 'In the basket!'
        : meters(result.travel) + comment + ' · ' + meters(distance(h, result.end)) + ' left'),
  );
  const eligible = canRetry(turn, used, result.result);
  if (eligible && mine()) {
    lastMiss = { lie: player().lie, shots: player().shots, plan: { ...plan } };
    updateMulligan();
  }
  landingTimer = setTimeout(() => {
    if (eligible && mine() && earlyTreeHit(result, projectedDistance)) {
      modal(
        'Early tree hit',
        '<p>Your throw went ' +
          meters(result.travel) +
          ' of a projected ' +
          meters(projectedDistance) +
          '. Use a mulligan to try again without adding a stroke?</p>',
        [button('Keep throw', accept), button('Use mulligan · M', replayFromPrompt, true)],
      );
      return;
    }
    if (eligible && !mine() && useRetry(h, player(), result)) return retryBot();
    accept();
  }, 900);
}
function replayFromPrompt() {
  close();
  requestReplay();
}
function retryBot() {
  used++;
  save();
  player().retry = true;
  const excuses = ['Wrong disc. Obviously.', 'That was a range check.', 'Wait, let me do that again.'];
  if (pending.tree) excuses.push('That tree moved.');
  say('David   “' + excuses[Math.floor(Math.random() * excuses.length)] + '”  ·  ' + mulligansLeft());
  $('hint').textContent = 'Space · Skip';
  engine.story({ kind: 'excuse', hero: 0, other: 1, lie: player().lie });
  phase = 'celebrate';
}
function accept() {
  close();
  const p = player();
  p.retry = false;
  p.shots++;
  p.lie = pending.end;
  p.done = pending.result === 'Chains!';
  const highlight = p.shots === 1 || distance(h, pending.points[0]) > 12;
  if (p.done && !celebrated && (highlight || (p.shots < h.par && Math.random() < 0.38))) {
    celebrated = true;
    const hug = turn !== 2 && (p.shots === 1 || Math.random() < 0.32);
    const other = hug ? 1 - turn : (turn + 1 + Math.floor(Math.random() * 2)) % 3;
    phase = 'celebrate';
    $('guide').hidden = true;
    say(name(turn) + ' · ' + (p.shots === 1 ? 'Did you see that!?' : hug ? 'Bring it in!' : 'Nice one!'));
    $('hint').textContent = 'Space · Skip';
    engine.story({ kind: hug ? 'hug' : 'five', hero: turn, other, lie: h });
    return;
  }
  advance();
}
function table() {
  const row = (label, par, v) =>
    '<tr><td>' + label + '</td><td>' + par + '</td>' + v.map((n) => '<td>' + n + '</td>').join('') + '</tr>';
  return (
    '<table><tr><th>Hole</th><th>Par</th>' +
    ids.map((i) => '<th>' + name(i) + '</th>').join('') +
    '</tr>' +
    card.map((r) => row(r.hole, r.par, r.scores)).join('') +
    row(
      'Total',
      card.reduce((s, r) => s + r.par, 0),
      totals(card).map(relative),
    ) +
    '</table>'
  );
}
function complete() {
  phase = 'summary';
  const result = scores.map((p) => p.shots);
  card.push({ hole: h.n, par: h.par, scores: result });
  order = [...order].sort((a, b) => result[a] - result[b]);
  save();
  if (card.length === 18) {
    phase = 'final';
    engine.story({ kind: 'clubhouse' });
    for (const id of ['guide', 'toolbar', 'hint', 'map', 'status', 'notice', 'meter']) $(id).hidden = true;
    setTimeout(finale, 2200);
    return;
  }
  const win = ids.filter((i) => result[i] === Math.min(...result));
  modal(
    win.length > 1 ? 'Tied on ' + h.n : name(win[0]) + ' takes ' + h.n,
    '<p>Par ' + h.par + '</p>' + table() + '<p>' + name(order[0]) + ' has the honours.</p>',
    [button('Next hole →', openHole, true)],
  );
}
function finale() {
  const total = totals(card),
    win = ids.filter((i) => total[i] === Math.min(...total));
  modal(
    win.length > 1 ? win.map(name).join(' & ') + ' tie' : name(win[0]) + ' wins!',
    '<p>18 holes · ' + ids.map((i) => name(i) + ' ' + relative(total[i])).join(' · ') + '</p>',
    [
      button('Scorecard', () =>
        modal('The Sunday Three', table(), [button('Back', finale), button('Save results', download, true)]),
      ),
      button('Play again', () => location.reload(), true),
    ],
    false,
    true,
  );
}
function download() {
  const data = [
    'Täby • The Sunday Three   |   Playing as ' + name(human),
    'Hole,Par,' + ids.map(name).join(','),
    ...card.map((r) => [r.hole, r.par, ...r.scores].join(',')),
    'To par,,' + totals(card).map(relative).join(','),
  ];
  const a = document.createElement('a');
  a.download = 'Taby-' + name(human) + '.txt';
  a.href = URL.createObjectURL(new Blob([data.join('\n')], { type: 'text/plain' }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function menu(which) {
  if (opened === 'menu') {
    close();
    return;
  }
  if (!ready() || pressed) return;
  $('meter').hidden = true;
  const back = button('Back · Esc', close);
  if (which === 'scores')
    modal('Scorecard', table() + '<p>David · ' + mulligansLeft() + '</p>', [back], true);
  if (which === 'help')
    modal(
      'On the tee',
      '<p>Drag to aim or use the arrow keys. A and D adjust lean. F switches between backhand and forehand. B opens your bag. ' +
        (director ? 'V shows the full flight path for one throw, three times per round.' : 'V toggles the flight line.') + '</p>' +
        '<p>Hold Space to build power. Release when the bar turns gold for a perfect throw. Hold longer and power stays at 100%, but aim and tilt drift. Esc cancels the throw.</p>' +
        '<p>The arrow points downwind. Expect more turn into a headwind and earlier fade with a tailwind. Crosswinds lift the underside or push the top down.</p>' +
        '<p>Inside ' +
        roster[human].puttRange +
        ' m, click when the dot crosses the centre. Space skips computer throws. C opens the scorecard.</p>' +
        '<p>Lowest score starts the next hole. After everyone tees off, the farthest from the basket throws next. As David, click Rethrow or press M after a miss, twice per round.</p>',
      [back, button('Player selection', () => location.reload())],
      true,
    );
  if (which === 'bag' && !putt()) {
    sound('open');
    modal('Your bag', '<p>Speed · Glide · Turn · Fade</p><div class="discs"></div>', [back], true);
    bag.forEach((b, i) => {
      const pick = button('', () => {
        disc = plan.disc = i;
        sound('pick');
        close();
        aim();
        hint();
      });
      pick.innerHTML =
        '<i class="disc" style="--disc:' +
        b.color +
        '"></i>' +
        b.name +
        '<span>' +
        b.type +
        '</span>' +
        [b.speed, b.glide, b.turn, b.fade].join(' / ');
      if (i === disc) pick.className = 'selected';
      panel.querySelector('.discs').append(pick);
    });
  }
}
for (const id of ['scores', 'bag', 'help']) $(id).onclick = () => menu(id);
let music = true,
  effects = true;
$('music').onclick = () => {
  music = !music;
  audio?.setMusic(music);
  $('music').textContent = 'Music ' + (music ? 'on' : 'off');
};
$('sound').onclick = () => {
  effects = !effects;
  audio?.setEffects(effects);
  $('sound').textContent = 'FX ' + (effects ? 'on' : 'off');
};
function press() {
  if (!ready() || pressed) return;
  if (putt()) {
    if (dot) launch({ ...timedPutt(h, player().lie, dot, roster[turn].puttRange, roster[turn].effects), player: turn });
    return;
  }
  pressed = { time: performance.now() };
}
function release() {
  if (!pressed) return;
  const elapsed = performance.now() - pressed.time - 220;
  pressed = null;
  if (!ready() || elapsed < 0) {
    aim();
    $('meter').hidden = true;
    return;
  }
  const golfer = roster[human];
  const shot = playerRelease(plan, playerCharge(elapsed, golfer), golfer, player().shots);
  if (isPerfect(shot)) sound('perfect');
  launch(shot);
}
$('world').onpointerdown = (e) => {
  if (e.button !== 0 || !ready()) return;
  $('world').setPointerCapture(e.pointerId);
  if (putt()) press();
  else drag = { x: e.clientX, y: e.clientY };
};
$('world').onpointermove = (e) => {
  if (!ready() || putt() || pressed) return;
  if (drag) {
    plan.aim += (e.clientX - drag.x) * 0.16;
    plan.pitch = clamp(plan.pitch + (drag.y - e.clientY) * 0.12, -30, 40);
    drag = { x: e.clientX, y: e.clientY };
    aim();
    hint();
  }
};
$('world').onpointerup = () => {
  drag = null;
};
$('world').onpointercancel = $('world').onpointerup;
function cancelCharge() {
  if (pressed && ready()) {
    aim();
    $('meter').hidden = true;
  }
  pressed = drag = null;
}
window.onblur = cancelCharge;
window.onkeydown = (e) => {
  if (phase === 'lobby' || phase === 'final' || phase === 'summary') return;
  if (e.code === 'Space') e.preventDefault();
  if (opened) {
    if (phase === 'landing' && e.code === 'KeyM' && !e.repeat) return replayFromPrompt();
    if (opened === 'menu' && ['Escape', 'KeyB', 'KeyC'].includes(e.code)) close();
    return;
  }
  if (pressed && e.code === 'Escape') return cancelCharge();
  if (e.code === 'KeyM' && !e.repeat) return requestReplay();
  if (e.code === 'Space' && !e.repeat) {
    if (!ready()) skip();
    else press();
    return;
  }
  if (!ready() || pressed) return;
  if (!e.repeat && e.code === 'KeyC') return menu('scores');
  if (!e.repeat && e.code === 'Escape') return menu('help');
  if (putt()) return;
  switch (e.code) {
    case 'KeyB':
      if (!e.repeat) menu('bag');
      return;
    case 'KeyF':
      if (!e.repeat) plan.style = switchStyle(plan.style);
      break;
    case 'KeyV':
      if (!e.repeat) preview = director ? viewsUsed < viewLimit : !preview;
      break;
    case 'KeyA':
      plan.lean = Math.max(-45, plan.lean - 1);
      break;
    case 'KeyD':
      plan.lean = Math.min(45, plan.lean + 1);
      break;
    case 'ArrowUp':
      plan.pitch = Math.min(40, plan.pitch + 0.5);
      break;
    case 'ArrowDown':
      plan.pitch = Math.max(-30, plan.pitch - 0.5);
      break;
    case 'ArrowLeft':
      plan.aim -= 0.5;
      break;
    case 'ArrowRight':
      plan.aim += 0.5;
      break;
    default:
      return;
  }
  aim();
  hint();
};
window.onkeyup = (e) => {
  if (e.code === 'Space' && pressed) release();
};
function showMeter(id, released = false) {
  const element = id === 'putting' ? $('putting').querySelector('svg') : $(id);
  element.classList.toggle('released', released);
  $('meter').hidden = false;
  $('power').hidden = id !== 'power';
  $('perfect').hidden = id !== 'perfect';
  $('miss').hidden = id !== 'miss';
  $('putting').hidden = id !== 'putting';
}
$('meter').onanimationend = (e) => {
  if (e.animationName === 'meter-fade') $('meter').hidden = true;
};
function drawPower(elapsed) {
  const { power, late } = chargePower(elapsed);
  if (late) $('power').style.setProperty('--drift', missSeverity(elapsed));
  if (pressed.power === power && pressed.late === late) return;
  Object.assign(pressed, { power, late });
  const shot = { ...plan, power, late };
  displayPower(shot, aim(shot), false);
}
function displayPower(shot, travel, released) {
  const { power } = shot;
  showMeter('power', released);
  $('power').classList.toggle('in-window', isPerfect(shot));
  $('power').classList.toggle('overheld', shot.late);
  if (shot.late) $('power').setAttribute('aria-valuetext', '100%, late release');
  else $('power').removeAttribute('aria-valuetext');
  $('power').setAttribute('aria-valuenow', power);
  $('fill').style.width = power + '%';
  $('percent').textContent = power + '%';
  $('range').textContent = preview ? meters(travel) : released ? '' : 'Release';
}
function frame() {
  requestAnimationFrame(frame);
  const now = performance.now();
  if (phase === 'watch') {
    const t = clamp((now - startTime - 1250) / 550, 0, 1);
    engine.charging(t * t * (3 - 2 * t) * 0.72);
    if (t === 1) launch(plan);
  } else if (ready()) {
    if (putt()) {
      dot = meter(human, distance(h, player().lie), now - startTime);
      showMeter('putting');
      $('target').setAttribute('r', 100 * dot.radius);
      $('dot').setAttribute('transform', 'translate(' + dot.x * 100 + ' ' + -dot.y * 100 + ')');
    } else if (pressed && now - pressed.time >= 220) {
      drawPower(playerCharge(now - pressed.time - 220, roster[human]));
    } else $('meter').hidden = true;
  }
}
init()
  .then(frame)
  .catch((e) => {
    $('tag').textContent = 'Could not start. Open this file in a desktop browser with WebGL 2 enabled.';
    console.error(e);
  });
