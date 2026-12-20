import { styleForFade } from '../src/flightPath';
import { golfers, next, playerTarget } from '../src/localRound';
import { longPuttDistance, stance, distance, tee, bag, clamp, simulate, aimPutt } from '../src/course';

export const mulliganLimit = 1;
export const choices = golfers.filter((g) => g.model !== 'player');
export const roster = choices.slice(0, 3);

// The standalone round always has three seats. Guest players take the third seat.
export function seatPlayer(choice) {
  roster[2] = choices[Math.max(2, choice)];
  return Math.min(choice, 2);
}
export const ids = [0, 1, 2];
export function meter(id, d, ms) {
  return playerTarget(roster[id], d, ms);
}
export { next };
export function totals(rows) {
  return ids.map((i) => rows.reduce((sum, r) => sum + r.scores[i] - r.par, 0));
}
export const relative = (n) => (n === 0 ? 'E' : n > 0 ? '+' + n : String(n));

// Known gaps on the opening shots. Values are for an average arm.
const lines = [
  [4, 0, 0, 8, 65],
  [4, 1, 0, 9, 70],
  [4, 0, -2.5, 0, 95],
  [3, 0, 0, 10, 75],
  [0, 1, 0, 0, 70],
  [7, 1, 0, 6, 75],
  [7, 0, 0, 12, 75],
  [4, 1, 0, 10, 55],
  [3, 1, 0, -3, 90],
  [7, 0, 0.5, 4, 80],
  [3, 1, 0, 1, 75],
  [2, 1, 0, 6, 80],
  [7, 0, 0, 8, 70],
  [4, 1, 2.5, 1, 95],
  [4, 0, -16, 4, 75],
  [3, 0, -0.5, 3, 95],
  [2, 1, -4.5, 4, 95],
  [4, 1, 0, -2, 70],
];
const number = (h) => parseInt(h.n, 10);
function powerFor(id, disc, power) {
  const offset = 400 / (20 + bag[disc].speed * 0.62);
  return clamp((power + offset) / roster[id].speed - offset, 12, 99);
}
// Find a line from an unfamiliar lie. Prefer a playable landing to a long
// throw into the trees. These candidates still go through Rapier on release.
function findLine(h, lie, base, backhand) {
  const d = distance(h, lie);
  const trees = h.trees.filter((t) => distance(lie, t) < Math.min(d + 4, 108));
  let best = Infinity,
    choice = base;
  for (const offset of [0, 5, -5, 12, -12, 21, -21, 35, -35, 60, -60]) {
    for (const power of [26, 42, 56, 70, 84, 97]) {
      const s = {
        ...base,
        disc: d > 80 ? 6 : 3,
        style: styleForFade(base.leftHanded, !backhand && offset < 0),
        aim: base.aim + offset,
        power,
      };
      const path = simulate(h, s, lie).points;
      let cost = distance(h, path.at(-1)) + Math.abs(offset) * 0.05;
      if (cost >= best) continue;
      for (const tree of trees) {
        if (
          path.some(
            (p, k) =>
              k % 2 === 0 &&
              p.y < tree.base + tree.height &&
              (p.x - tree.x) ** 2 + (p.z - tree.z) ** 2 < (tree.radius + 0.32) ** 2,
          )
        ) {
          cost += 60;
          break;
        }
      }
      if (cost < best) {
        best = cost;
        choice = s;
      }
    }
  }
  return choice;
}
export function playerStance(id, h, lie) {
  const { puttRange, speed, effects } = roster[id];
  return {
    ...stance(h, lie, undefined, puttRange, effects?.leftHanded ? { leftHanded: true } : undefined),
    ...(effects?.windFactor && { windFactor: effects.windFactor }),
    ...(effects?.champLuck && { champLuck: effects.champLuck }),
    player: id,
    speedFactor: speed,
  };
}
export function botShot(id, h, p, random = Math.random) {
  const lie = p.lie,
    d = distance(h, lie),
    n = number(h);
  const base = playerStance(id, h, lie);
  const scatter = () => random() + random() - 1;
  if (base.style === 'PUTT') {
    const error = Math.min(1.9, d / 10 + Math.max(0, d - 5) * 0.08) / roster[id].putting;
    return {
      ...aimPutt(h, lie, scatter() * error, scatter() * error * 0.65, roster[id].puttRange),
      ...(base.leftHanded && { leftHanded: true }),
      player: id,
    };
  }
  let plan;
  if (!p.shots && id === 0 && [3, 9, 14].includes(n) && !p.retry) {
    // Big, high backhands, never more than three in a round.
    const [aim, pitch, power] = n === 3 ? [-42, 35, 100] : n === 9 ? [-23, 29, 85] : [-28, 28, 99];
    plan = { ...base, disc: 8, lean: 23, aim, pitch, power: powerFor(id, 8, power) };
  } else if (!p.shots && !(id === 1 && lines[n - 1][1] && n !== 5)) {
    const [disc, fadeRight, aim, rise, power] = lines[n - 1];
    plan = {
      ...base,
      disc,
      style: styleForFade(base.leftHanded, fadeRight),
      aim: base.aim + aim,
      pitch: base.pitch + rise,
      power: powerFor(id, disc, power),
    };
  } else plan = findLine(h, lie, base, id === 1);
  const loose = random() < [0.29, 0.16, 0.25][id];
  const spread = loose ? [2.6, 1.7, 1.9][id] : [0.63, 0.8, 0.95][id];
  return {
    ...plan,
    ...(id === 0 && p.retry && { minRemaining: longPuttDistance }),
    aim: plan.aim + scatter() * 4 * spread,
    pitch: plan.pitch + scatter() * 2.5 * spread,
    lean: plan.lean + scatter() * 4 * spread,
    power: clamp(plan.power + scatter() * 8 * spread, 10, 99),
  };
}
export function canRetry(id, used, result) {
  return id === 0 && used < mulliganLimit && result !== 'Chains!';
}
export function earlyTreeHit(shot, projected) {
  // A late kick back toward the tee or a good forward skip shouldn't interrupt play.
  return projected > 0 && shot.treeDistance <= projected / 2 && shot.travel <= projected / 2;
}
export function useRetry(h, p, shot) {
  if (shot.result === 'Chains!' || shot.settings.style === 'PUTT') return false;
  // A lucky kick into putting range is worth keeping. Judge the rest
  // by how much closer David got, even if the disc travelled far sideways.
  const remaining = distance(h, shot.end);
  if (remaining <= roster[0].puttRange) return false;
  return remaining > distance(h, p.lie) * (shot.tree ? 0.45 : 0.72);
}
export function newHole() {
  return ids.map(() => ({ lie: tee, shots: 0, done: false }));
}
