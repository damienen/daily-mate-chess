import { expect, test } from 'vitest';
import { Chess } from 'chess.js';
import { POOL, puzzleFor } from './puzzles';

const LINES: Record<string, string[]> = {
  tmp1: ['b2b7', 'g8h8', 'a1a8'],
  tmp2: ['b7b2', 'g1h1', 'a8a1'],
  tmp3: ['e1f2', 'h2h3', 'a8e4', 'h3h2', 'e4h7'],
};

test.each(POOL)('$id solution is legal and ends in mate', (p) => {
  const c = new Chess(p.fen);
  expect(c.turn()).toBe(p.side);
  const line = LINES[p.id]!;
  for (const m of line) {
    expect(c.move({ from: m.slice(0, 2), to: m.slice(2, 4) })).toBeTruthy();
  }
  expect(c.isCheckmate()).toBe(true);
  expect(Math.ceil(line.length / 2)).toBe(p.par);
});

test('puzzleFor wraps', () => {
  expect(puzzleFor(POOL.length)).toBe(POOL[0]);
});
