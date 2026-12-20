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

test('David’s two mulligans are listed in all player pickers', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    for (const props of [{ solo: true }, {}, { lobby: { picks: [], seat: 0 } }]) {
      act(() => root.render(<Picker {...props} />));
      const perks = host.querySelector('.player-perks');
      expect(perks).toHaveTextContent('2 mulligans per round');
      expect(perks.children).toHaveLength(3);
    }
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('only the host can change the shared aim assist checkbox', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  const setPreview = jest.fn();
  const render = (seat, preview) => act(() => root.render(
    <Picker lobby={{ picks: [], seat, preview, setPreview }} />
  ));
  try {
    render(0, false);
    const assist = host.querySelector('.aim-choice input');
    act(() => assist.click());
    expect(setPreview).toHaveBeenCalledWith(true);
    render(1, true);
    expect(assist).toBeChecked();
    expect(assist).toBeDisabled();
    expect(host).toHaveTextContent('Set by host');
    act(() => assist.click());
    expect(setPreview).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
