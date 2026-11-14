import { expect, test } from 'vitest';
import { isValidFenBoard, parseFenBoard } from './fen';

test('start position', () => {
  const b = parseFenBoard('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  expect(b).toHaveLength(64);
  expect(b[0]).toBe('r');
  expect(b[60]).toBe('K');
  expect(b[27]).toBeNull();
});

test('isValidFenBoard', () => {
  expect(isValidFenBoard('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBe(true);
  expect(isValidFenBoard('6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27')).toBe(true);
  expect(isValidFenBoard('8/8/8/8/8/8/8/8')).toBe(true);
  expect(isValidFenBoard('')).toBe(false);
  expect(isValidFenBoard('8/8/8/8/8/8/8')).toBe(false); // 7 ranks
  expect(isValidFenBoard('9/8/8/8/8/8/8/8 w - - 0 1')).toBe(false);
  expect(isValidFenBoard('7/8/8/8/8/8/8/8 w - - 0 1')).toBe(false); // short rank
  expect(isValidFenBoard('pppppppp1/8/8/8/8/8/8/8 w - - 0 1')).toBe(false); // long rank
  expect(isValidFenBoard('xxxxxxxx/8/8/8/8/8/8/8 w - - 0 1')).toBe(false);
  expect(isValidFenBoard('44/8/8/8/8/8/8/8 w - - 0 1')).toBe(true); // odd but 8 squares
});
