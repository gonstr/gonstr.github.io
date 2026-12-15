import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

test('the hidden disc golf button is available on the home page', () => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    act(() => root.render(<App />));
    expect(host.querySelector('button[aria-label="Play disc golf"]')).toBeTruthy();
  } finally {
    act(() => root.unmount());
    delete global.IS_REACT_ACT_ENVIRONMENT;
  }
});
