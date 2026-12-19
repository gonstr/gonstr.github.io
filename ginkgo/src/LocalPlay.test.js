import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { LocalScores, Picker } from './LocalPlay';

test('completed holes use distinct score badges while an ongoing hole stays ungraded', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const game = {
    rows: [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ par: 4, scores: [n, 4] })),
    players: [{ shots: 1 }, { shots: 2, done: true }],
  };
  try {
    act(() => root.render(<LocalScores game={game} lineup={[{name: 'A'}, {name: 'B'}]} par={3} />));
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows.map((row) => row.cells[2].firstElementChild?.title)).toEqual([
      'Hole in one', 'Eagle', 'Birdie', 'Par', 'Bogey', 'Double bogey', 'Triple bogey',
      'Quadruple bogey or worse', undefined,
    ]);
    expect(rows.at(-1).cells[3].firstElementChild).toHaveAttribute('title', 'Birdie');
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('David’s free rethrow is listed only in local and online multiplayer', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    for (const props of [{ solo: true }, {}, { lobby: { picks: [], seat: 0 } }]) {
      act(() => root.render(<Picker {...props} />));
      const perks = host.querySelector('.player-perks');
      expect(perks.textContent.includes('Free rethrow per round')).toBe(!props.solo);
      expect(perks.children).toHaveLength(props.solo ? 2 : 3);
    }
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
