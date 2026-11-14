import { expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { POOL, puzzleFor } from './puzzles';

test('pool size and unique ids', () => {
  expect(POOL.length).toBeGreaterThanOrEqual(60);
  expect(new Set(POOL.map((p) => p.id)).size).toBe(POOL.length);
});

test.each(POOL)('$id is a valid live position', (p) => {
  const c = new Chess(p.fen);
  expect(c.isGameOver()).toBe(false);
  expect(c.turn()).toBe(p.side);
  expect(p.par).toBeGreaterThanOrEqual(3);
  expect(p.par).toBeLessThanOrEqual(7);
});

test('week trend: Monday easier than Sunday', () => {
  expect(POOL[0]!.rating).toBeLessThan(POOL[6]!.rating);
});

test('puzzleFor wraps', () => {
  expect(puzzleFor(POOL.length).id).toBe(POOL[0]!.id);
});
