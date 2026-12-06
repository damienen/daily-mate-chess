import { expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { POOL, puzzleFor, resultsId } from './puzzles';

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

test('day 27 (#1) plays the easy entry 14 and keeps its results apart', () => {
  expect(puzzleFor(27)).toBe(POOL[14]);
  expect(puzzleFor(27).par).toBe(3);
  expect(resultsId(27)).toBe('27b');
  expect(puzzleFor(28)).toBe(POOL[28]);
  expect(resultsId(28)).toBe('28');
});
