import { expect, test } from 'vitest';
import { EPOCH_MS } from './constants';
import { lineText, msUntilNext, nextStreak, postTitle, puzzleDate, puzzleNumber, score, shownStreak, unscore } from './daily';

const D = 86400000;

test('puzzleNumber / date / countdown', () => {
  expect(puzzleNumber(EPOCH_MS)).toBe(0);
  expect(puzzleNumber(EPOCH_MS + D - 1)).toBe(0);
  expect(puzzleNumber(EPOCH_MS + D)).toBe(1);
  expect(puzzleNumber(EPOCH_MS - 5)).toBe(0);
  expect(puzzleDate(0).getUTCDay()).toBe(1);
  expect(msUntilNext(EPOCH_MS + 1000)).toBe(86399000);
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
  expect(postTitle(5, 'w', 4)).toBe('Daily Chess #6: White to move, mate in 4');
});

test('lineText numbers moves from the position, for either side to move', () => {
  expect(lineText('8/8/8/8/8/8/8/8 w - - 0 27', ['Qa5+', 'Kb7', 'Nd6+'])).toBe('27. Qa5+ Kb7 28. Nd6+');
  expect(lineText('8/8/8/8/8/8/8/8 b - - 0 14', ['Qh4+', 'Kg1', 'Qh2#'])).toBe('14… Qh4+ 15. Kg1 Qh2#');
});
