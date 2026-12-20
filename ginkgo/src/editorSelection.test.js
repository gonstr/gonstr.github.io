import { rectangle, touches, clickTarget } from './editorSelection';
import { inventory } from './ObjectLibrary';
import { validCourseFile } from './courseFile';

test('a reverse drag picks overlapping symbols even when their centers are outside', () => {
  const box = rectangle(15, 9, 10, 2);
  expect(box).toEqual(rectangle(10, 2, 15, 9));
  const tree = { kind: 'tree', x: 9, y: 6, r: 0.25, height: 12 };
  expect(touches(tree, box, 4)).toBe(true);
  expect(touches({ ...tree, x: 8 }, box, 4)).toBe(false);
  expect(touches({ kind: 'brush', x: 9, y: 1, r: 1 }, box, 4)).toBe(false);
  expect(touches({ kind: 'rock', x: 9, y: 1, r: 1.5 }, box, 4)).toBe(true);
});

test('outcrop selection follows rotation, even for a narrow selection strip', () => {
  const ledge = { kind: 'ledge', x: 0, y: 0, r: 8, ry: 1, angle: Math.PI / 2 };
  const strip = rectangle(-2, 7, 2, 7);
  expect(touches(ledge, strip, 1)).toBe(true);
  expect(touches({ ...ledge, angle: 0 }, strip, 1)).toBe(false);
});

test.each(['taby', 'homeward'])('every library preset is valid on %s', (course) => {
  const changes = {};
  for (const group of Object.values(inventory(course === 'taby'))) {
    for (const { kind, species, values } of group) {
      const id = kind + ':1:' + Object.keys(changes).length;
      changes[id] = { kind, hole: '1', x: 130, y: 280, ...(species && { species }), ...values };
    }
  }
  expect(Object.keys(changes)).toHaveLength(12);
  expect(validCourseFile({ version: 1, course, changes }, course)).toBe(true);
});

test('offsets must be finite, within range and attached to a movable obstacle', () => {
  const valid = (kind, offset) =>
    validCourseFile(
      {
        version: 1,
        course: 'taby',
        changes: {
          [kind + ':1']: { kind, hole: '1', x: 42, y: 20, r: 1, ry: 2, height: 3, angle: 0, offset },
        },
      },
      'taby'
    );
  expect(valid('rock', -0.55)).toBe(true);
  expect(valid('brush', 0.25)).toBe(true);
  for (const value of [Infinity, NaN, 13, -13, '3']) expect(valid('rock', value)).toBe(false);
  expect(valid('ledge', 2)).toBe(false);
});

test('re-arming select at the same spot cycles through overlapping trees', () => {
  const hits = ['front', 'back'];
  const previous = { x: 24, y: 40 };
  const click = (ids, x = 24) => clickTarget(hits, new Set(ids), previous, x, 40);
  expect(click([])).toBe('front');
  expect(click(['front'], 26)).toBe('back');
  expect(click(['back'])).toBe('front');
  expect(click(['back'], 45)).toBe('front');
  expect(click(['front', 'back'])).toBe('front');
});
