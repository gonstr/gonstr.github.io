import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

jest.mock('./fairway', () => ({}));
jest.mock('./physics', () => ({ loadPhysics: () => new Promise(() => {}) }));

let host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  host = document.createElement('div');
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  window.history.replaceState(null, '', '/');
  localStorage.clear();
  delete global.IS_REACT_ACT_ENVIRONMENT;
});

async function visit(path) {
  window.history.replaceState(null, '', path);
  await act(async () => { root.render(<App />); });
}

test('the landing page only links to public disc golf, even with the old game hash', async () => {
  await visit('/#discgolf');
  expect(host.querySelectorAll('a')).toHaveLength(1);
  expect(host.querySelector('a')).toHaveAttribute('href', '/discgolf/');
  expect(host.querySelector('button')).toBeNull();
});

test('public play offers solo and multiplayer without special modes', async () => {
  await visit('/discgolf/#discgolf');
  expect(host).not.toHaveTextContent('Two special modes made for Anna');
  expect(host).toHaveTextContent('Singleplayer');
  expect(host).toHaveTextContent('Local multiplayer');
  expect(host).toHaveTextContent('Online multiplayer');
  act(() => host.querySelector('.golf-choice').click());
  expect(host.querySelectorAll('.golf-choice')).toHaveLength(2);
  expect(host).toHaveTextContent('Free play');
  expect(host).not.toHaveTextContent(/Challenge|Story/);
});

test('the red spore opens only the two special courses and the guide stays separate', async () => {
  await visit('/ginko');
  const guide = host.querySelector('.guide-spore');
  const game = host.querySelector('.game-spore');
  expect(guide).toHaveAttribute('aria-label', 'Disc flight guide');
  expect(game).toHaveAttribute('aria-label', 'Play disc golf');
  await act(async () => { game.click(); });
  expect(window.location.hash).toBe('#discgolf');
  expect(host.querySelector('.golf-choices h1')).toHaveTextContent(/^Disc Golf/);
  expect(host.querySelector('.golf-dedication')).toHaveTextContent('Two special modes made for Anna');
  const choices = host.querySelectorAll('.golf-choice');
  expect(choices).toHaveLength(2);
  expect(choices[0]).toHaveTextContent(/Shot Challenges.*Homeward · 9 holes/);
  expect(choices[1]).toHaveTextContent(/A Disc Golf Story.*Täby Disc Golf · 18 holes/);
  const link = host.querySelector('.golf-choices a');
  expect(link).toHaveAttribute('href', '/discgolf/');
  expect(link).toHaveTextContent('Play regular Disc Golf →');
  act(() => {
    window.history.replaceState(null, '', '/ginko/');
    window.dispatchEvent(new Event('hashchange'));
  });
  await act(async () => { host.querySelector('.guide-spore').click(); });
  expect(window.location.hash).toBe('#flight');
});

test.each([
  ['/discgolf/', false],
  ['/ginko/#discgolf', true],
])('Homeward keeps the selected mode in the holes panel on %s', async (path, challenge) => {
  await visit(path);
  if (!challenge) act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelector('.golf-choice').click());
  expect(!!host.querySelector('.challenge-list')).toBe(challenge);
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); });
  expect(host.querySelector('.holes')).toBeTruthy();
  expect(host.querySelector('[aria-label="Play mode"]')).toBeNull();
  expect(host.textContent.includes('Locked')).toBe(challenge);
});
