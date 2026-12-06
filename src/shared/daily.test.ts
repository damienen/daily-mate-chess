import { expect, test } from 'vitest';
import { EPOCH_MS } from './constants';
import { difficulty, lineText, nextStreak, postTitle, puzzleDate, puzzleNumber, score, shownStreak, unscore } from './daily';

const D = 86400000;

test('puzzleNumber / date / countdown', () => {
  expect(puzzleNumber(EPOCH_MS)).toBe(0);
  expect(puzzleNumber(EPOCH_MS + D - 1)).toBe(0);
  expect(puzzleNumber(EPOCH_MS + D)).toBe(1);
  expect(puzzleNumber(EPOCH_MS - 5)).toBe(0);
  expect(puzzleDate(0).getUTCDay()).toBe(1);
});

test('score ordering and round trip', () => {
  expect(score(1, 9, 50)).toBeLessThan(score(2, 3, 0));
  expect(score(2, 4, 99)).toBeLessThan(score(2, 5, 0));
  expect(score(2, 4, 10)).toBeLessThan(score(2, 4, 11));
  expect(unscore(score(3, 7, 123))).toEqual({ tries: 3, moves: 7 });
});

test('nextStreak', () => {
  expect(nextStreak(null, 5, 5)).toEqual({ current: 1, best: 1, last: 5 });
  expect(nextStreak({ current: 3, best: 4, last: 4 }, 5, 5)).toEqual({ current: 4, best: 4, last: 5 });
  const done = { current: 4, best: 4, last: 5 };
  expect(nextStreak(done, 5, 5)).toEqual(done);
  expect(nextStreak({ current: 3, best: 9, last: 2 }, 5, 5)).toEqual({ current: 1, best: 9, last: 5 });
  const old = { current: 3, best: 4, last: 4 };
  expect(nextStreak(old, 3, 5)).toEqual(old); // archive play
});

test('shownStreak', () => {
  expect(shownStreak({ current: 4, best: 6, last: 5 }, 6)).toEqual({ current: 4, best: 6 });
  expect(shownStreak({ current: 4, best: 6, last: 4 }, 6)).toEqual({ current: 0, best: 6 });
  expect(shownStreak(null, 6)).toEqual({ current: 0, best: 0 });
});

test('postTitle', () => {
  expect(postTitle(32, { side: 'w', par: 4, rating: 1500 })).toBe('Daily Mate #6 (Medium): White to move, mate in 4');
  expect(postTitle(27, { side: 'w', par: 3, rating: 911 })).toBe('Daily Mate #1 (Easy): White to move, mate in 3');
});

test('difficulty bands', () => {
  expect([1299, 1300, 1699, 1700, 1999, 2000, 2299, 2300].map(difficulty)).toEqual([
    'Easy', 'Medium', 'Medium', 'Hard', 'Hard', 'Very hard', 'Very hard', 'Expert',
  ]);
});

test('lineText numbers moves from the position, for either side to move', () => {
  expect(lineText('8/8/8/8/8/8/8/8 w - - 0 27', ['Qa5+', 'Kb7', 'Nd6+'])).toBe('27. Qa5+ Kb7 28. Nd6+');
  expect(lineText('8/8/8/8/8/8/8/8 b - - 0 14', ['Qh4+', 'Kg1', 'Qh2#'])).toBe('14… Qh4+ 15. Kg1 Qh2#');
});
