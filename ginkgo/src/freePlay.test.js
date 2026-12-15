import { loadBest, recordBest } from './freePlay';

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

test('keeps the fewest throws per hole, including over-par finishes', () => {
  expect(loadBest('A')).toBeNull();
  recordBest('A', 9);
  recordBest('B', 1);
  expect(loadBest('A')).toBe(9);
  recordBest('A', 3);
  recordBest('A', 6, 9);
  expect(loadBest('A')).toBe(3);
  expect(loadBest('B')).toBe(1);
});

test('keeps the session best when saving fails', () => {
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage disabled');
  });
  expect(recordBest('A', 5, 2)).toEqual({ best: 2, unsaved: true });
});
