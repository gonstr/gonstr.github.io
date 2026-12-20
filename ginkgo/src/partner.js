import { styleForFade } from './flightPath';
import { david, matchFor } from './matches';
import { longPuttDistance, aimPutt, distance, simulate, stance, tee } from './course';

export const holed = (result) => result?.result === 'Chains!';
export function partnerRound(opens = true, flower = false) {
  return { opens, turn: opens, throws: 0, last: null, flower };
}

export function partnerAtTee(hole, opens, flower) {
  // The player leads off David's match, including on older saved tees.
  return partnerRound(hole.n === '3' ? false : opens, flower);
}

export function nextStarter({ partner, throws }) {
  return partner.throws === throws ? partner.opens : partner.throws < throws;
}

const rethrowLines = [
  'Yep, that was the warm-up. I’m throwing again!',
  'Wrong basket. I’m throwing again.',
  'Great line. Wrong sport. I’m throwing again.',
  'That one was for the squirrels. I’m throwing again.',
  'The disc slipped. I’m throwing again.',
  'I picked the wrong disc. I’m throwing again.',
  'Wait, let me do that again.',
  'Nobody saw that. Especially you. I’m throwing again.',
];

// Free play only retains the latest flight. Keep one human checkpoint per hole,
// independent of any partner throws that happen before the player requests R.
export function playerCheckpoint(entry, settings) {
  const { history, throws, score, misses, herTree } = entry;
  return { history, throws, score, misses, herTree, settings };
}

export function rethrowPlayer(entry, waitForPartner = false) {
  if (!entry.checkpoint) return entry;
  const { history, throws, score, misses, herTree } = entry.checkpoint;
  return {
    ...entry,
    history, throws, score, misses, herTree,
    checkpoint: null,
    moment: null,
    resultSeen: false,
    walked: false,
    answer: undefined,
    partner: entry.partner && { ...entry.partner, turn: waitForPartner },
    rethrowPending: waitForPartner,
  };
}

export function finishThrow(entry, result, computer, freePlay, hole, roll = Math.random()) {
  const withDavid = matchFor(hole.n) === david;
  // His single declared rethrow leaves both lies and the stroke count untouched.
  if (computer && (hole.n === '4' || hole.n === '6') && result.settings?.trick && !holed(result)) {
    // Pick once at landing so the line stays put during the announcement.
    const lines = [
      ...rethrowLines,
      ...(result.tree
        ? ['That tree moved. I’m throwing again!', 'That tree wasn’t there yesterday. I’m throwing again.']
        : []),
    ];
    return { ...entry, partner: { ...entry.partner, retry: true }, retry: lines[Math.floor(roll * lines.length)] };
  }
  const next = computer
    ? { ...entry, partner: { ...entry.partner, retry: false, throws: entry.partner.throws + 1, last: result } }
    : { ...entry, throws: entry.throws + 1, history: freePlay ? [result] : [...entry.history, result] };
  if (!next.partner) return next;

  const human = next.history.at(-1);
  const guest = next.partner.last;
  // Both players drive before comparing lies. On a tie, switch players.
  let turn = !computer;
  if (holed(guest)) turn = false;
  else if (holed(human)) turn = true;
  else if (human && guest) {
    const away = distance(guest.end, hole) - distance(human.end, hole);
    if (away !== 0) turn = away > 0;
  }
  const paired = { ...next, partner: { ...next.partner, turn } };
  if (computer && entry.rethrowPending) {
    paired.partner.turn = false;
    paired.rethrowPending = false;
  }
  if (!hole.n) return paired;
  if (withDavid) {
    if (computer && holed(guest) && next.partner.throws === 1) {
      paired.moment = { kind: 'five', origin: tee, finished: holed(human), line: 'Did you see that!?' };
    }
    if (holed(human) && holed(guest)) {
      paired.score = { you: next.throws, david: next.partner.throws };
      if (Number(hole.n) === david.last) paired.moment = { kind: 'five', finished: true, origin: hole };
    }
    return paired;
  }
  return afterShot(paired, result, computer, hole, roll);
}

export function planRethrow(random = Math.random) {
  return random() < 0.5 ? '4' : '6';
}

// A shared beat on the green takes precedence over routine celebrations.
const greens = { 11: 'flower', 15: 'rest', 16: 'exchange', 17: 'kiss' };
function afterShot(entry, shot, bot, hole, roll) {
  const { partner, history, throws } = entry;
  const finished = holed(history.at(-1)) && holed(partner.last);
  const score = bot ? partner.throws : throws;
  const putt = shot.settings?.style === 'PUTT' && !holed(shot);
  const misses = entry.misses || 0;
  const green = greens[hole.n];
  const otherTree = bot ? entry.herTree : entry.hisTree;
  let kind;
  // Keep the main story beats. Give the other holes space to play out
  // without interrupting a shot and then playing a second scene at the pin.
  if (holed(shot) && score === 1) kind = 'ace';
  else if (green && finished) {
    if (green !== 'rest' || roll < 0.5) kind = green;
  } else if (!green && hole.n !== '18' && !entry.reacted && roll < 0.5) {
    if (finished) {
      if (hole.n === '13' && partner.throws !== throws) kind = 'bump';
    } else if (shot.tree && shot.tree === otherTree) kind = 'laugh';
    else if (hole.n === '9' && !bot && throws === 1) kind = 'five';
    else if (hole.n === '10' && shot.tree) kind = 'tree';
    else if (putt && bot && distance(shot.points[0], hole) < 6) kind = 'oops';
    else if (putt && !bot && misses >= 1) kind = 'comfort';
    else if (holed(shot) && score === hole.par - 1) kind = 'birdie';
  }
  const moment = kind
    ? {
        kind,
        bot: kind === 'bump' ? partner.throws < throws : bot,
        finished,
        origin: finished || holed(shot) ? hole : shot.points[0],
        disc: history.at(-1)?.settings?.disc,
      }
    : null;
  return {
    ...entry,
    moment,
    score: finished ? { you: throws, tom: partner.throws } : entry.score,
    reacted: entry.reacted || !!kind,
    misses: misses + Number(putt && !bot),
    ...(shot.tree && { [bot ? 'hisTree' : 'herTree']: shot.tree }),
    partner: { ...partner, flower: partner.flower || kind === 'flower' },
  };
}

// Local knowledge: disc, hand, aim and pitch offsets, power for the usual
// landing zones. The actual lie, flight, collisions and putts decide the score.
const routes = {
  4: [[3, 'LHFH', 0, 10, 75]],
  5: [[0, 'LHBH', 0, 0, 70]],
  6: [[7, 'LHBH', 0, 6, 75]],
  9: [[3, 'RHFH', 0, -3, 90]],
  10: [[7, 'RHBH', 0.5, 4, 80]],
  11: [[3, 'RHFH', 0, 1, 75]],
  12: [[2, 'RHFH', 0, 6, 80]],
  13: [[7, 'RHBH', 0, 8, 70]],
  14: [
    [4, 'RHFH', 2.5, 1, 95],
    [2, 'RHBH', -7, 0, 80],
  ],
  15: [
    [4, 'RHBH', -16, 4, 75],
    [3, 'RHFH', 0, 0, 80],
  ],
  16: [[3, 'RHBH', -0.5, 3, 95]],
  17: [
    [2, 'RHFH', -4.5, 4, 95],
    [2, 'RHFH', 5, 3, 80],
  ],
  18: [[4, 'RHFH', 0, -2, 70]],
};

export function chooseThrow(h, partner, random = Math.random, rethrowHole) {
  const lie = partner.last?.end || tee;
  const effects = matchFor(h.n) === david ? { leftHanded: true } : undefined;
  const base = stance(h, lie, undefined, undefined, effects);
  const scatter = () => random() + random() - 1;
  const d = distance(h, lie);
  if (base.style === 'PUTT') {
    // Leave tap-ins alone. Longer attempts vary in both line and height.
    const error = Math.min(1.85, d / 10 + Math.max(0, d - 5) * 0.085);
    return aimPutt(h, lie, scatter() * error, scatter() * error * 0.65, undefined, effects);
  }
  // Vary the release, leaving the actual trees and terrain to decide the miss.
  function release(plan) {
    const loose = random() < 0.32;
    return {
      ...plan,
      aim: plan.aim + scatter() * (loose ? 7 : 4),
      pitch: plan.pitch + scatter() * (loose ? 5 : 2.5),
      power: Math.min(99, plan.power + scatter() * (loose ? 16 : 8)),
      lean: plan.lean + scatter() * (loose ? 10 : 4),
    };
  }
  if (matchFor(h.n) === david && !partner.throws) {
    // Send Aurora over the left canopy and let it sweep back onto the green.
    if (h.n === '3')
      return {
        ...base,
        disc: 8,
        style: 'LHBH',
        lean: 23 + scatter() * 3,
        aim: -42 + scatter() * 5,
        pitch: 35 + scatter() * 2,
        power: 100,
      };
    // Rehearsed backhand putter lines. These still fly through the physics world.
    if (h.n === '5')
      return { ...base, disc: 0, style: 'LHBH', lean: 0, aim: -2.2, pitch: 9.17578125, power: 65 };
    if (h.n === '7') {
      const offset = random() < 0.5 ? 3 : 4;
      return { ...base, disc: 7, style: 'LHFH', aim: base.aim + offset, pitch: base.pitch + 12, power: 75 };
    }
    const [disc, style, aim, pitch, power] = routes[h.n][0];
    if (h.n === rethrowHole) {
      // Catch the opening gate on 4 or 6, then retry with the same disc.
      const offset = h.n === '4' ? 12.5 : 19;
      return { ...base, trick: true, disc, style, aim: base.aim + offset, pitch: base.pitch + pitch, power };
    }
    const plan = release({ ...base, disc, style, aim: base.aim + aim, pitch: base.pitch + pitch, power });
    return partner.retry ? { ...plan, minRemaining: longPuttDistance } : plan;
  }
  const route = routes[h.n]?.[partner.throws];
  if (route && (!partner.throws || (d > 42 && d < 87))) {
    const [disc, style, aim, pitch, power] = route;
    return release({
      ...base,
      disc,
      style,
      aim: base.aim + aim,
      pitch: base.pitch + pitch,
      power,
    });
  }
  // Recover from a tree kick by comparing short and long lines from the new lie.
  let best = Infinity,
    choice = base;
  const trees = h.trees.filter((t) => distance(lie, t) < Math.min(d + 5, 90));
  for (const angle of [0, 7, -7, 18, -18, 36, -36, 65, -65]) {
    for (const power of [32, 50, 66, 85]) {
      const style = styleForFade(base.leftHanded, angle < 0);
      const s = { ...base, disc: 3, power, aim: base.aim + angle, style };
      const { points } = simulate(h, s, lie);
      const score = distance(h, points.at(-1)) + 0.03 * Math.abs(angle);
      if (score >= best) continue;
      if (
        trees.some((tree) =>
          points.some(
            (p) =>
              p.y < tree.base + tree.height &&
              (p.x - tree.x) ** 2 + (p.z - tree.z) ** 2 < (tree.radius + 0.14) ** 2,
          ),
        )
      )
        continue;
      best = score;
      choice = s;
    }
  }
  return release(choice);
}
