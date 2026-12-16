import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

test('the guide and game spores open separate pages from home', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<App />));
    const guide = host.querySelector('.guide-spore');
    const game = host.querySelector('.game-spore');
    expect(guide.getAttribute('aria-label')).toBe('Disc flight guide');
    expect(game.getAttribute('aria-label')).toBe('Play disc golf');
    act(() => game.click());
    expect(window.location.hash).toBe('#discgolf');
    act(() => {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new Event('hashchange'));
    });
    act(() => host.querySelector('.guide-spore').click());
    expect(window.location.hash).toBe('#flight');
  } finally {
    act(() => root.unmount());
    window.history.replaceState(null, '', '/');
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
