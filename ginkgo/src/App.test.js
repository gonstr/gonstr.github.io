import { act } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import * as course from './course';

jest.mock('./fairway', () => ({ disposeCourse: jest.fn() }));
jest.mock('./physics', () => ({ loadPhysics: () => new Promise(() => {}) }));

let host, root;
beforeEach(() => {
  global.IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom does not implement the native dialog methods.
  HTMLDialogElement.prototype.showModal = jest.fn();
  HTMLDialogElement.prototype.close = jest.fn();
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
  if (!challenge) {
    act(() => host.querySelector('.golfers button').click());
    act(() => host.querySelector('.local-start button').click());
  }
  expect(!!host.querySelector('.challenge-list')).toBe(challenge);
  expect(host.querySelector('[aria-keyshortcuts="V"]')).toHaveAttribute('aria-pressed', String(challenge));
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); });
  expect(host.querySelector('.holes')).toBeTruthy();
  expect(host.querySelector('[aria-label="Play mode"]')).toBeNull();
  expect(host.textContent.includes('Locked')).toBe(challenge);
});

test('solo can switch guides but local multiplayer shares the setup selection', async () => {
  await visit('/discgolf/');
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelector('.golf-choice').click());
  expect(host.querySelector('.local-start button')).toBeDisabled();
  expect(host.querySelector('.aim-choice')).toBeNull();
  const cards = host.querySelectorAll('.golfers button');
  expect(cards).toHaveLength(6);
  expect(cards[5]).toHaveTextContent('Paul McBeth');
  expect(cards[5]).toHaveTextContent('The Goat');
  expect(cards[5]).toHaveTextContent('Tree kicks favor the fairway');
  expect(cards[4]).not.toHaveTextContent('flight previews');
  for (const card of cards) {
    expect(card.querySelector('.player-perks')).not.toHaveTextContent(/Director’s Cut|Champ Luck|Clutch|[·•]/);
  }
  expect(cards[4]).toHaveTextContent('Kevin');
  expect(cards[4]).toHaveTextContent('The professional');
  expect(cards[4]).toHaveTextContent('Steady putts');
  expect(cards[4]).not.toHaveTextContent(/wind/i);
  act(() => cards[0].click());
  act(() => cards[2].click());
  expect(host.querySelectorAll('.golfers [aria-pressed="true"]')).toHaveLength(1);
  act(() => host.querySelector('.local-start button').click());
  expect(host.querySelector('.hole-label')).toHaveTextContent('Tom');
  expect(host.querySelector('.wind-reading')).toHaveTextContent('m/s');
  expect(host.querySelector('.wind-reading')).not.toHaveTextContent('Wind Read');
  const eye = host.querySelector('[aria-keyshortcuts="V"]');
  const toggle = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); });
  expect(eye).toHaveAttribute('aria-pressed', 'false');
  toggle();
  expect(eye).toHaveAttribute('aria-pressed', 'true');
  act(() => eye.click());
  expect(eye).toHaveAttribute('aria-pressed', 'false');
  expect(eye.closest('footer')).toBeTruthy();
  expect(host.querySelector('footer [aria-keyshortcuts="R"]')).toHaveTextContent('Restart hole');
  const escape = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  act(() => host.querySelector('[title="Menu · Esc"]').click());
  expect(host.querySelector('.round-menu')).toHaveTextContent('Resume');
  toggle();
  escape();
  expect(host.querySelector('.round-menu')).toBeNull();
  expect(eye).toHaveAttribute('aria-pressed', 'false');
  escape();
  act(() => host.querySelector('.resume').click());
  expect(host.querySelector('.round-menu')).toBeNull();
  escape();
  act(() => host.querySelector('.round-menu button:last-child').click());
  act(() => host.querySelectorAll('.golf-choice')[1].click());
  act(() => host.querySelector('.golf-choice').click());
  const assist = host.querySelector('.aim-choice input[type="checkbox"]');
  expect(assist.closest('[role="group"]')).toHaveAccessibleName('Lobby settings');
  expect(assist).toHaveAccessibleName('Aim assist');
  const kevin = host.querySelectorAll('.golfers button')[4];
  expect(kevin).toHaveTextContent('3 flight previews per round');
  expect(assist).not.toBeChecked();
  act(() => assist.click());
  expect(assist).toBeChecked();
  expect(kevin).not.toHaveTextContent('flight previews');
  const golfers = host.querySelectorAll('.golfers button');
  act(() => kevin.click());
  act(() => golfers[1].click());
  act(() => host.querySelector('.local-start button').click());
  const locked = host.querySelector('[title^="Flight path"]');
  expect(locked).toBeDisabled();
  toggle();
  expect(locked).toHaveAttribute('aria-pressed', 'true');
});

test('putting hides the guide and ignores V without losing the previous setting', async () => {
  const putting = jest.spyOn(course, 'putting').mockReturnValue(false);
  try {
    await visit('/ginko/#discgolf');
    act(() => host.querySelector('.golf-choice').click());
    const eye = () => host.querySelector('[aria-label="Aim assist"]');
    const path = () => host.querySelector('.course-map polyline[stroke="white"]');
    expect(eye()).toHaveAttribute('aria-pressed', 'true');
    expect(path()).toBeTruthy();
    const refresh = () => act(() => host.querySelector('[aria-label="Music"]').click());
    putting.mockReturnValue(true);
    refresh();
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); });
    expect(eye()).toBeNull();
    expect(path()).toBeNull();
    putting.mockReturnValue(false);
    refresh();
    expect(eye()).toHaveAttribute('aria-pressed', 'true');
    expect(path()).toBeTruthy();
  } finally {
    putting.mockRestore();
  }
});

test('the Täby solo picker returns to course selection with Escape', async () => {
  await visit('/discgolf/');
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelectorAll('.golf-choice')[1].click());
  expect(host.querySelector('.local-picker')).toHaveTextContent('Täby Disc Golf');
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(host.querySelector('h1')).toHaveTextContent('Choose a course');
});

test('Kevin sees the wind without a perk label in the header', async () => {
  await visit('/discgolf/');
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelectorAll('.golfers button')[4].click());
  act(() => host.querySelector('.local-start button').click());
  expect(host.querySelector('.hole-label')).toHaveTextContent('Kevin');
  expect(host.querySelector('.wind-reading')).toHaveTextContent(/m\/s$/);
});

test('Kevin can activate a full preview with V in a short-guide round', async () => {
  await visit('/discgolf/');
  act(() => host.querySelectorAll('.golf-choice')[1].click());
  act(() => host.querySelector('.golf-choice').click());
  const cards = host.querySelectorAll('.golfers button');
  act(() => cards[4].click());
  act(() => cards[0].click());
  act(() => host.querySelector('.local-start button').click());
  const guide = host.querySelector('[aria-label="Director’s Cut"]');
  expect(guide).toHaveTextContent('3/3');
  const activate = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); });
  activate();
  expect(guide).toHaveAttribute('aria-pressed', 'true');
  expect(guide).toBeDisabled();
  activate();
  expect(guide).toHaveAttribute('aria-pressed', 'true');
});

test('Kevin uses the standard solo guide without a setup selector or use limit', async () => {
  await visit('/discgolf/');
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelector('.golf-choice').click());
  act(() => host.querySelectorAll('.golfers button')[4].click());
  expect(host.querySelector('.aim-choice, select')).toBeNull();
  act(() => host.querySelector('.local-start button').click());
  const guide = host.querySelector('[aria-label="Aim assist"]');
  expect(guide).toHaveAttribute('aria-pressed', 'false');
  for (let i = 0; i < 4; i++) {
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyV' })); });
    expect(guide).toHaveAttribute('aria-pressed', 'true');
    act(() => guide.click());
    expect(guide).toHaveAttribute('aria-pressed', 'false');
  }
});

test.each(['Resonance', 'Facets'])('%s opens only from its own Ginkgo spore', async name => {
  const id = name.toLowerCase();
  await visit('/#' + id);
  expect(host.querySelector('.secret-spore, iframe')).toBeNull();
  await visit('/ginko/');
  expect(host.querySelectorAll('.secret-spore')).toHaveLength(4);
  expect(host.querySelector('iframe')).toBeNull();
  act(() => host.querySelector(`[aria-label="Play ${name}"]`).click());
  expect(window.location.hash).toBe('#' + id);
  expect(host.querySelector('iframe')).toHaveAttribute('src', `/ginko/${id}.html`);
  expect(host.querySelector('.secret-spore')).toBeNull();
});

test.each(['Resonance', 'Facets'])('a direct %s link closes onto the leaf', async name => {
  await visit('/ginko/#' + name.toLowerCase());
  act(() => host.querySelector(`[aria-label="Close ${name}"]`).click());
  expect(window.location.pathname).toBe('/ginko/');
  expect(window.location.hash).toBe('');
  expect(host.querySelector(`.${name.toLowerCase()}-spore`)).toBeTruthy();
});
