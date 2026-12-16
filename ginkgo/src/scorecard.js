import { tom } from './matches';
export function scorecard(holes, round, match = tom) {
  const { first, last, key } = match;
  const scores = {};
  const rows = [];
  let par = 0,
    you = 0,
    guest = 0,
    played = 0;
  holes.forEach((hole, index) => {
    if (!(Number(hole.n) >= first && Number(hole.n) <= last)) return;
    const score = round[index].score;
    const complete = [score?.you, score?.[key]].every((n) => Number.isSafeInteger(n) && n > 0);
    rows.push({ hole, score: complete ? score : null });
    if (!complete) return;
    scores[hole.n] = { you: score.you, [key]: score[key] };
    par += hole.par;
    you += score.you;
    guest += score[key];
    played++;
  });
  return { rows, scores, played, par, you, [key]: guest, match };
}

export function relative(throws, par) {
  const delta = throws - par;
  return delta === 0 ? 'E' : delta > 0 ? '+' + delta : String(delta);
}

export function matchResult(card) {
  const guest = card[card.match.key];
  if (card.you === guest) return 'It’s a tie!';
  return card.you < guest ? 'You won!' : card.match.name + ' won!';
}
