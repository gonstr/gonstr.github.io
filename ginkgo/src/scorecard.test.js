import { david, tom } from './matches';
import { scorecard, relative, matchResult } from './scorecard';
import { finishThrow, partnerRound } from './partner';
import { loadTee, saveTee } from './lastTee';

const holes = [
  { n: '8B', par: 4 },
  { n: '9', par: 3 },
  { n: '14', par: 4 },
  { n: '18', par: 3 },
  { n: '8A', par: 3 },
];
test('counts only completed shared holes, including 9 and 18, against their own par', () => {
  const score = { you: 2, tom: 5 };
  const card = scorecard(holes, [{ score }, { score }, {}, { score: { you: 4, tom: 6 } }, { score }]);
  expect(card).toMatchObject({ played: 2, par: 6, you: 6, tom: 11 });
  expect(card.rows).toHaveLength(3);
  expect(relative(card.you, card.par)).toBe('E');
  expect(relative(card.tom, card.par)).toBe('+5');
  expect(relative(2, 3)).toBe('-1');
  saveTee('taby', holes[2], { opens: true, flower: false, scores: card.scores });
  expect(loadTee().paired.scores).toEqual({ 9: score, 18: { you: 4, tom: 6 } });
  localStorage.clear();
});

test('a replay replaces the score only once both players finish', () => {
  const score = { you: 5, tom: 4 };
  const entry = { score, history: [], throws: 0, partner: partnerRound() };
  const chains = { result: 'Chains!' };
  const first = finishThrow(entry, chains, true, true, holes[1], 0.8);
  expect(first.score).toEqual(score);
  expect(finishThrow(first, chains, false, true, holes[1], 0.8).score).toEqual({ you: 1, tom: 1 });
});

test.each([david, tom])('shows wins, losses and ties against $name', (match) => {
  const result = (you) => matchResult({ match, you, [match.key]: 17 });
  expect(result(16)).toBe('You won!');
  expect(result(17)).toBe('It’s a tie!');
  expect(result(18)).toBe(match.name + ' won!');
});
