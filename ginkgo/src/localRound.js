import { chargeTime, clamp, distance, puttTarget, stance, tee } from './course';

export const golfers = [
  {
    name: 'David',
    mulligan: true,
    model: 'practice',
    speed: 1.15,
    power: 120,
    puttRange: 18,
    putting: 1,
    color: '#ffc563',
    title: 'The wildcard',
    note: 'Big hyzers. Fast meter. One free rethrow per round.',
  },
  {
    name: 'Maxi',
    model: 'maxi',
    speed: 0.93,
    power: 90,
    puttRange: 21,
    putting: 1.36,
    color: '#80cfff',
    title: 'The closer',
    note: 'Steady release. Extra time on putts up to 21 m.',
  },
  {
    name: 'Tom',
    extraWindow: 80,
    model: 'partner',
    speed: 1,
    power: 100,
    puttRange: 18,
    putting: 1,
    color: '#cded85',
    title: 'The all-rounder',
    note: 'A wider perfect release window of 200 ms.',
  },
  {
    name: 'Anna',
    perfectBonus: 12,
    model: 'player',
    speed: 0.86,
    power: 80,
    puttRange: 18,
    putting: 1,
    drift: 0.5,
    color: '#ffad79',
    title: 'The precision player',
    note: '+12% power on perfect releases. Half the usual drift on late throws.',
  },
].map((golfer) => ({ ...golfer, meter: golfer.power / 100 }));

// Hold the full-power reading for the extra time, then resume the usual drift ramp.
export function playerCharge(ms, golfer) {
  const elapsed = chargeTime(ms, golfer?.meter ?? 1);
  if (!golfer?.extraWindow || elapsed <= 1500) return elapsed;
  return Math.max(1500, elapsed - golfer.extraWindow);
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
    used: false,
  };
}

export function golferStance(golfer, hole, lie, current) {
  const plan = stance(hole, lie, current, golfer?.puttRange);
  if (!golfer) return plan;
  return { ...plan, speedFactor: golfer.speed, drift: golfer.drift, perfectBonus: golfer.perfectBonus };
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
  if (!done && lineup[turn].mulligan && !game.used && !game.pending) {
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
  if (upcoming !== undefined) return { ...updated, turn: upcoming };
  const scores = players.map((p) => p.shots);
  return { ...updated, complete: true, rows: [...rows, { scores, par: hole.par }] };
}

export function takeMulligan(game) {
  if (!game.pending || game.used) return game;
  const players = game.players.slice();
  const { disc, style } = game.pending.settings;
  if (style !== 'PUTT') players[game.turn] = { ...players[game.turn], disc, style };
  return { ...game, players, pending: null, used: true };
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
