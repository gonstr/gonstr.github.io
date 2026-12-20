import { chargePower, chargeTime, clamp, distance, puttTarget, releaseThrow, stance, tee } from './course';

export const mulliganLimit = 2;
export const viewLimit = 3;

export const golfers = [
  {
    name: 'David',
    mulligan: true,
    effects: { leftHanded: true, perfectBonus: 10, hardSkip: true },
    model: 'practice',
    speed: 1.07,
    power: 110,
    consistency: 90,
    puttRange: 18,
    putting: 1,
    color: '#ffc563',
    title: 'The wildcard',
    perks: [`${mulliganLimit} mulligans per round`, 'Longer perfect throws', 'Bigger skips on hard ground'],
  },
  {
    name: 'Maxi',
    model: 'maxi',
    speed: 0.93,
    power: 90,
    consistency: 110,
    puttRange: 21,
    putting: 1.36,
    effects: { edgeRisk: 0.5 },
    color: '#80cfff',
    title: 'The closer',
    perks: ['Longer putt range', 'More time on long putts', 'Fewer chain-outs'],
  },
  {
    name: 'Tom',
    extraWindow: 80,
    approachRange: 40,
    model: 'partner',
    speed: 1,
    power: 100,
    consistency: 100,
    puttRange: 18,
    putting: 1,
    color: '#cded85',
    title: 'The all-rounder',
    perks: ['Wider perfect window', 'Slower approach meter'],
  },
  {
    name: 'Anna',
    effects: { forest: true, downhillGrip: true },
    model: 'player',
    speed: 0.9,
    power: 85,
    consistency: 100,
    puttRange: 18,
    putting: 1,
    color: '#ffad79',
    title: 'The forest whisperer',
    perks: ['Fly through branches', 'Extra glide on perfect throws', 'Less downhill roll'],
  },
  {
    name: 'Kevin',
    model: 'kevin',
    speed: 1.035,
    power: 105,
    consistency: 120,
    puttRange: 23,
    putting: 1.55,
    effects: { edgeRisk: 0.35 },
    directorsView: true,
    slipChance: 0.1,
    color: '#d5c5ff',
    title: 'The professional',
    perks: [`${viewLimit} flight previews per round`, 'Steady putts', 'Fewer chain-outs', '10% tee slip risk'],
  },
  {
    name: 'Paul McBeth',
    title: 'The Goat',
    model: 'paul',
    color: '#ff96ce',
    speed: 1.15,
    power: 120,
    consistency: 130,
    puttRange: 25,
    putting: 1.8,
    extraWindow: 200,
    effects: { champLuck: 0.8, edgeRisk: 0 },
    perks: [
      'Tree kicks favor the fairway',
      'Wider perfect window',
      'No edge chain-outs',
    ],
  },
].map((golfer) => ({ ...golfer, meter: 100 / golfer.consistency }));

// Hold the full-power reading for the extra time, then resume the usual drift ramp.
export function playerCharge(ms, golfer, meters = Infinity) {
  // Stretch only the climb to full power. Keep the perfect and late windows in real time.
  if (golfer?.approachRange && meters > golfer.puttRange && meters <= golfer.approachRange) {
    ms = ms < 1800 ? ms / 1.2 : ms - 300;
  }
  const elapsed = chargeTime(ms, golfer?.meter ?? 1);
  if (!golfer?.extraWindow || elapsed <= 1500) return elapsed;
  return Math.max(1500, elapsed - golfer.extraWindow);
}

// Roll once on release. The recorded shot carries the stumble through replays.
export function playerRelease(settings, elapsed, golfer, throws, random = Math.random) {
  if (throws === 0 && golfer?.slipChance && settings.style !== 'PUTT' && random() < golfer.slipChance) {
    const side = random() < 0.5 ? -1 : 1;
    return {
      ...settings,
      ...chargePower(elapsed),
      slip: true,
      aim: settings.aim + side * (4 + random() * 4),
      lean: settings.lean + side * 4,
    };
  }
  return releaseThrow(settings, elapsed, random);
}

export function playerTarget(profile, d, ms, rhythm) {
  const skill = 1 + (profile.putting - 1) * clamp((d - 3) / 9, 0, 1);
  return puttTarget(d, ms / skill, rhythm);
}

export function next(order, players, hole) {
  const active = order.filter((i) => !players[i].done);
  return (
    active.find((i) => !players[i].shots) ??
    active.sort((a, b) => distance(players[b].lie, hole) - distance(players[a].lie, hole))[0]
  );
}

export function startLocal(lineup) {
  return {
    order: lineup.map((_, i) => i),
    turn: 0,
    players: lineup.map(() => ({ shots: 0, lie: tee, done: false, disc: 6, history: [] })),
    rows: [],
    used: 0,
    viewsUsed: 0,
  };
}

export function golferStance(golfer, hole, lie, current) {
  const plan = stance(hole, lie, current, golfer?.puttRange, golfer?.effects);
  if (!golfer) return plan;
  return { ...plan, speedFactor: golfer.speed };
}

export function localStance(game, lineup, hole, current) {
  const { turn, players } = game;
  const { lie, disc, style } = players[turn];
  const plan = golferStance(lineup[turn], hole, lie, current || { disc, style: style || 'RHBH' });
  return { ...plan, player: turn };
}

export function recordLocal(game, lineup, hole, result) {
  const { turn, order, rows } = game;
  if (game.complete || result.settings.player !== turn) return game;
  const done = result.result === 'Chains!';
  if (!done && lineup[turn].mulligan && game.used < mulliganLimit && !game.pending) {
    return { ...game, pending: result };
  }
  const players = game.players.slice();
  const current = players[turn];
  const { disc, style } = result.settings;
  players[turn] = {
    ...current,
    shots: current.shots + 1,
    lie: result.end,
    history: [result],
    done,
    ...(style !== 'PUTT' && { disc, style }),
  };
  const upcoming = next(order, players, hole);
  const updated = { ...game, players, pending: null };
  if (lineup[turn].directorsView && style !== 'PUTT' && result.settings.directorsView) {
    updated.viewsUsed = Math.min(viewLimit, (game.viewsUsed ?? 0) + 1);
  }
  if (upcoming !== undefined) return { ...updated, turn: upcoming };
  const scores = players.map((p) => p.shots);
  return { ...updated, complete: true, rows: [...rows, { scores, par: hole.par }] };
}

export function takeMulligan(game) {
  if (!game.pending || game.used >= mulliganLimit) return game;
  const players = game.players.slice();
  const { disc, style } = game.pending.settings;
  if (style !== 'PUTT') players[game.turn] = { ...players[game.turn], disc, style };
  return { ...game, players, pending: null, used: Number(game.used) + 1 };
}

export function advanceLocal(game) {
  const order = [...game.order].sort((a, b) => game.players[a].shots - game.players[b].shots);
  const players = game.players.map(({ disc, style }) => ({
    disc, style, shots: 0, lie: tee, history: [], done: false,
  }));
  return { ...game, order, turn: order[0], players, complete: false };
}

export function localTotals(game) {
  return game.players.map((_, i) => game.rows.reduce((sum, r) => sum + r.scores[i] - r.par, 0));
}
