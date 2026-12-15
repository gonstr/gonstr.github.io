import { bag, holes } from './course';

// Angles are relative to spin. A negative bank is hyzer with either hand.
const shapes = {
  flat: [
    'Throw a flat midrange shot',
    'Release a midrange within 3° of flat and carry at least 25 m.',
    (f) => Math.abs(f.angle) <= 3 && f.run >= 25,
  ],
  bh: [
    'Backhand hyzer',
    'Throw backhand with at least 10° of hyzer (A) to curve left.',
    (f) => !f.fore && f.angle <= -10 && f.min <= -10 && f.left,
  ],
  fh: [
    'Forehand hyzer',
    'Throw forehand with at least 10° of hyzer (D) to curve right.',
    (f) => f.fore && f.angle <= -10 && f.min <= -10 && f.left,
  ],
  flip: [
    'Hyzer flip',
    'Start with at least 8° of hyzer and let the disc rise to flat.',
    (f) => f.angle <= -8 && f.max >= -2,
  ],
  turn: [
    'Backhand turnover',
    'Throw backhand within 5° of flat and let the disc bank at least 8° right.',
    (f) => !f.fore && turnover(f),
  ],
  spike: [
    'Backhand spike hyzer',
    'Throw backhand at least 18° up with 20° or more hyzer for a steep dive left.',
    (f) => !f.fore && f.angle <= -20 && f.pitch >= 18 && f.peak >= 3 && f.drop >= 1.5 && f.left,
  ],
  reverse: [
    'Forehand turnover',
    'Throw forehand within 5° of flat and let the disc bank at least 8° left.',
    (f) => f.fore && turnover(f),
  ],
  force: [
    'Backhand forced anhyzer',
    'Throw backhand with the outer edge raised at least 18° to force the disc right.',
    (f) => !f.fore && f.angle >= 18 && f.right,
  ],
};
function turnover(f) {
  return Math.abs(f.angle) <= 5 && f.max >= 8 && f.right;
}
const understable = (disc) => disc.turn <= -2;
const overstable = (disc) => disc.turn === 0 && disc.fade >= 3;

function challenge(key, type, stability) {
  const [shape, tip, qualifies] = shapes[key];
  // Use the same eligible discs for the instructions and the flight check.
  const eligible = bag.filter((d) => (!type || d.type === type) && (!stability || stability(d)));
  const mold = eligible.length === 1 ? eligible[0].name : null;
  const label = mold || (type === 'Fairway' ? 'a fairway driver' : null);
  const instruction = label ? 'Use ' + label + '. ' : '';
  const rating = stability === understable && !mold ? 'Use turn −2 or lower. ' : '';
  return {
    title: label ? shape + ' with ' + label : shape + (rating ? ' (turn −2 or lower)' : ''),
    tip: instruction + rating + tip,
    test: (f) => eligible.includes(f.disc) && qualifies(f),
  };
}
export const quests = [
  [challenge('flat', 'Midrange')],
  [challenge('bh', 'Fairway')],
  [challenge('fh', 'Approach')],
  [challenge('flip', 'Midrange', understable)],
  [challenge('turn', 'Midrange', understable), challenge('fh', 'Fairway')],
  [challenge('spike', 'Approach')],
  [challenge('reverse', 'Distance', understable)],
  [challenge('force', 'Fairway', overstable)],
  [challenge('spike'), challenge('reverse', null, understable)],
];

export function flightFacts({ settings: s, points, airCount = points.length }) {
  if (s.style === 'PUTT') return null;
  const fore = s.style === 'RHFH',
    sign = fore ? -1 : 1;
  const rad = (s.aim * Math.PI) / 180;
  const start = points[0];
  let min = 90,
    max = -90,
    run = 0,
    peak = 0,
    left = false,
    right = false,
    dy = 0;
  for (let i = 1; i < airCount; i++) {
    const p = points[i],
      x = p.x - start.x,
      z = p.z - start.z;
    const bank = p.bank * sign;
    min = Math.min(min, bank);
    max = Math.max(max, bank);
    run = Math.max(run, Math.hypot(x, z));
    dy = p.y - start.y;
    peak = Math.max(peak, dy);
    const lateral = sign * (x * Math.cos(rad) - z * Math.sin(rad));
    if (lateral < -0.6) left = true;
    if (lateral > 0.6) right = true;
  }
  return {
    fore,
    disc: bag[s.disc],
    angle: s.lean * sign,
    pitch: s.pitch,
    min,
    max,
    run,
    peak,
    drop: peak - dy,
    left,
    right,
  };
}
export function matches(step, shot) {
  if (!step) return false;
  const facts = flightFacts(shot);
  return !!(facts && facts.run >= 15 && step.test(facts));
}
export function progress(index, history) {
  const steps = quests[index];
  let count = 0;
  for (const shot of history) if (count < steps.length && matches(steps[count], shot)) count++;
  const holed = history.at(-1)?.result === 'Chains!';
  const limit = holes[index].par;
  const passed = holed && count === steps.length && history.length <= limit;
  return { steps, count, passed, over: holed || history.length >= limit, limit };
}
export const saveKey = 'alpine-disc-golf.quests.v1';
export function loadBest() {
  const best = [];
  try {
    const data = JSON.parse(localStorage.getItem(saveKey));
    if (Array.isArray(data))
      for (const h of holes) {
        const n = data[best.length];
        if (!Number.isInteger(n) || n < quests[h.id].length || n > h.par) break;
        best.push(n);
      }
  } catch {
    /* Play in memory if browser storage is unavailable. */
  }
  return best;
}
