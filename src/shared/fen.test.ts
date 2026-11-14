import { expect, test } from 'vitest';
import { parseFenBoard } from './fen';

test('start position', () => {
  const b = parseFenBoard('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  expect(b).toHaveLength(64);
  expect(b[0]).toBe('r');
  expect(b[60]).toBe('K');
  expect(b[27]).toBeNull();
});
