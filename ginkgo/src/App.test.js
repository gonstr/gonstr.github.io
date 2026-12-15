import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

test('the spore and cat open separate pages from home', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<App />));
    const guide = host.querySelector('.disc-spore');
    const game = host.querySelector('.hidden-cat');
    expect(guide.getAttribute('aria-label')).toBe('Disc flight guide');
    expect(game.getAttribute('aria-label')).toBe('Play disc golf');
    act(() => game.click());
    expect(window.location.hash).toBe('#homeward');
    act(() => {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new Event('hashchange'));
    });
    act(() => host.querySelector('.disc-spore').click());
    expect(window.location.hash).toBe('#flight');
  } finally {
    act(() => root.unmount());
    window.history.replaceState(null, '', '/');
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('the cat hides between different perches and waits while hovered', () => {
  jest.useFakeTimers();
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<App />));
    const cat = host.querySelector('.hidden-cat');
    const start = cat.dataset.perch;
    act(() => jest.advanceTimersByTime(11000));
    expect(cat.dataset.hiding).toBe('true');
    act(() => jest.advanceTimersByTime(6000));
    expect(cat.dataset.hiding).toBe('false');
    expect(cat.dataset.perch).not.toBe(start);
    const next = cat.dataset.perch;
    act(() => cat.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
    act(() => jest.advanceTimersByTime(30000));
    expect(cat.dataset.perch).toBe(next);
    expect(cat.dataset.hiding).toBe('false');
    act(() => cat.dispatchEvent(new MouseEvent('mouseout', { bubbles: true })));
    act(() => jest.advanceTimersByTime(11000));
    expect(cat.dataset.hiding).toBe('true');
  } finally {
    act(() => root.unmount());
    jest.useRealTimers();
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
