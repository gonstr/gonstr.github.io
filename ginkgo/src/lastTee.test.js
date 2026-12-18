import { loadSoloTee, saveFreeTee, loadTee, saveTee, teeIndex } from './lastTee';

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

test('restores the selected challenge without bypassing locks', () => {
  const holes = [{ id: 0 }, { id: 1 }, { id: 2 }];
  expect(teeIndex(loadTee(), holes, 1)).toBe(1);
  saveTee('challenge', holes[0]);
  expect(teeIndex(loadTee(), holes, 2)).toBe(0);
  saveTee('challenge', holes[2]);
  expect(teeIndex(loadTee(), holes, 1)).toBe(1);
  saveTee('free', holes[2]);
  expect(teeIndex(loadTee(), holes, 0)).toBe(2);
});

test('distinguishes 8A and 8B and only saves pairing details needed at the tee', () => {
  const holes = [{ n: '8B' }, { n: '8A' }, { n: '12' }];
  saveTee('taby', holes[1]);
  expect(teeIndex(loadTee(), holes, 0)).toBe(1);
  saveTee('taby', holes[2], { opens: false, flower: true, throws: 4 });
  expect(loadTee()).toEqual({ mode: 'taby', hole: '12', paired: { opens: false, flower: true } });
});

test('unavailable storage allows a fresh start', () => {
  jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error();
  });
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error();
  });
  saveTee('free', { id: 0 });
  expect(loadTee()).toEqual({ mode: 'challenge' });
});

test.each(['4', '6', 'used'])('remembers David’s rethrow state %s on reload', (rethrowHole) => {
  saveTee('taby', { n: '4' }, { opens: true, rethrowHole });
  expect(loadTee().paired.rethrowHole).toBe(rethrowHole);
});

test('course selection restores only the selected course, including the paired tee', () => {
  expect(loadTee('taby')).toEqual({ mode: 'taby' });
  saveTee('taby', { n: '5' }, { opens: true, rethrowHole: 'used' });
  expect(loadTee('homeward')).toEqual({ mode: 'challenge' });
  saveTee('free', { id: 4 });
  expect(loadTee('taby')).toMatchObject({ hole: '5', paired: { opens: true, rethrowHole: 'used' } });
  expect(loadTee('homeward')).toEqual({ mode: 'free', hole: 4 });
});

test('opening Homeward first preserves an older Täby story save', () => {
  const saved = { mode: 'taby', hole: '12', paired: { opens: true } };
  localStorage.setItem('alpine-disc-golf.last-tee.v1', JSON.stringify(saved));
  saveTee('challenge', { id: 0 });
  expect(loadTee('taby')).toEqual(saved);
});

test('a public round never restores or overwrites a hidden round', () => {
  saveTee('taby', { n: '4' }, { opens: true });
  saveTee('challenge', { id: 5 });
  expect(loadSoloTee('taby', false)).toEqual({ mode: 'taby' });
  expect(loadSoloTee('homeward', false)).toEqual({ mode: 'free' });
  saveFreeTee('taby', { n: '8A' });
  saveFreeTee('free', { id: 0 });
  expect(loadSoloTee('taby', false)).toEqual({ mode: 'taby', hole: '8A' });
  expect(loadSoloTee('homeward', false)).toEqual({ mode: 'free', hole: 0 });
  expect(loadSoloTee('taby', true)).toEqual({ mode: 'taby', hole: '4', paired: { opens: true } });
  expect(loadSoloTee('homeward', true)).toEqual({ mode: 'challenge', hole: 5 });
});

test('legacy free play cannot change the Homeward challenge launch', () => {
  saveTee('free', { id: 6 });
  expect(loadSoloTee('homeward', true)).toEqual({ mode: 'challenge' });
  expect(loadSoloTee('homeward', false)).toEqual({ mode: 'free', hole: 6 });
});
