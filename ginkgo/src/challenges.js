import { isForehand, releaseAngle, shotSpin } from './flightPath';
import { bag, defaults, holes } from './course';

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
  push: [
    'Pushing backhand hyzer',
    'Throw backhand with 10°+ hyzer. Carry 55 m forward and finish at least 2 m left of your aim. Try Swift at 20°.',
    (f) => !f.fore && f.angle <= -10 && f.forward >= 55 && f.lateral <= -2,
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
  flex: [
    'Backhand flex · 60 m',
    'Try Ridge with slight anhyzer. Fly at least 60 m, curving 1 m right of your aim, then 2 m back left.',
    (f) => !f.fore && f.run >= 60 && f.flex,
  ],
  spike: [
    'Backhand spike hyzer',
    'Lean with A to at least 20° hyzer. Raise Aim with ↑ to +18° or higher. Rise 3 m and drop 1.5 m while curving left before contact.',
    (f) => !spikeMiss(f),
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
function spikeMiss(f) {
  if (!f || f.fore) return 'Throw backhand';
  if (f.angle > -20) return 'Use A for at least 20° hyzer';
  // Compare the same precision as the Aim readout after mouse dragging.
  if (Number(f.pitch.toFixed(1)) < 18) return `Aim was ${f.pitch.toFixed(1)}° · Raise Aim to +18° or higher`;
  if (f.run < 15) return 'Fly 15 m before contact';
  if (f.peak < 3) return 'Rise at least 3 m above release';
  if (f.drop < 1.5) return 'Drop at least 1.5 m before contact';
  if (!f.left) return 'Curve left of your aim line';
  return null;
}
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
    eligible,
    title: label ? shape + ' with ' + label : shape + (rating ? ' (turn −2 or lower)' : ''),
    tip: instruction + rating + tip,
    feedback:
      key === 'spike'
        ? (shot) => {
            const facts = flightFacts(shot);
            return facts && !eligible.includes(facts.disc) ? 'Use ' + label : spikeMiss(facts);
          }
        : null,
    test: (f) => eligible.includes(f.disc) && qualifies(f),
  };
}
export const challenges = [
  [challenge('flat', 'Midrange')],
  [challenge('bh', 'Fairway')],
  [challenge('fh', 'Approach')],
  [challenge('flip', 'Midrange', understable)],
  [challenge('turn', 'Midrange', understable), challenge('push', null, understable)],
  [challenge('spike', 'Approach')],
  [challenge('reverse', 'Distance', understable)],
  [challenge('force', 'Fairway', overstable)],
  [challenge('spike'), challenge('reverse', null, understable), challenge('flex')],
];

export function teeDisc(index, previous = defaults.disc) {
  const { eligible } = challenges[index][0];
  if (eligible.includes(bag[previous])) return previous;
  if (eligible.includes(bag[defaults.disc])) return defaults.disc;
  return bag.indexOf(eligible.find((disc) => disc.turn === 0) ?? eligible[0]);
}

export function flightFacts({ settings: s, points, airCount = points.length }) {
  if (s.style === 'PUTT') return null;
  const fore = isForehand(s.style),
    sign = shotSpin(s);
  const rad = (s.aim * Math.PI) / 180;
  const start = points[0];
  let min = 90,
    max = -90,
    run = 0,
    peak = 0,
    left = false,
    right = false,
    forward = 0,
    lateral = 0,
    rightmost = 0,
    flex = false,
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
    forward = x * Math.sin(rad) + z * Math.cos(rad);
    lateral = sign * (x * Math.cos(rad) - z * Math.sin(rad));
    // Measure the return from the widest point, even if the disc finishes right of the aim line.
    rightmost = Math.max(rightmost, lateral);
    if (rightmost >= 1 && rightmost - lateral >= 2) flex = true;
    if (lateral < -0.6) left = true;
    if (lateral > 0.6) right = true;
  }
  return {
    fore,
    disc: bag[s.disc],
    angle: releaseAngle(s),
    pitch: s.pitch,
    min,
    max,
    run,
    peak,
    forward,
    lateral,
    drop: peak - dy,
    flex,
    left,
    right,
  };
}
export function matches(step, shot) {
  if (!step) return false;
  const facts = flightFacts(shot);
  return !!(facts && facts.run >= 15 && step.test(facts));
}
export function progress(index, history, freePlay = false) {
  const holed = history.at(-1)?.result === 'Chains!';
  if (freePlay) return { steps: [], count: 0, passed: false, over: holed, limit: null };
  const steps = challenges[index];
  let count = 0;
  for (const shot of history) if (count < steps.length && matches(steps[count], shot)) count++;
  const limit = holes[index].par;
  const passed = holed && count === steps.length && history.length <= limit;
  return { steps, count, passed, over: holed || history.length >= limit, limit };
}
// Holes unlock in order, so only the number completed needs to be stored.
export const saveKey = 'alpine-disc-golf.quests.v1';
export function loadCompleted() {
  try {
    const data = JSON.parse(localStorage.getItem(saveKey));
    if (Number.isInteger(data) && data >= 0 && data <= holes.length) return data;
    if (!Array.isArray(data)) return 0;

    // Older saves held one throw count per hole. Hole 5 used to be a par 5.
    let completed = 0;
    for (const h of holes) {
      const n = data[h.id];
      const limit = h.id === 4 ? 5 : h.par;
      if (!Number.isInteger(n) || n < challenges[h.id].length || n > limit) break;
      completed++;
    }
    return completed;
  } catch {
    return 0;
  }
}
