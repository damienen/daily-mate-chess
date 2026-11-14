import type { Puzzle } from '../shared/types';

// Temporary pool; Task 8 replaces it with the generated one.
export const POOL: Puzzle[] = [
  { id: 'tmp1', fen: '6k1/8/8/8/8/8/1R6/R5K1 w - - 0 1', side: 'w', par: 2, rating: 1000, gameUrl: '' },
  { id: 'tmp2', fen: 'r5k1/1r6/8/8/8/8/8/6K1 b - - 0 1', side: 'b', par: 2, rating: 1000, gameUrl: '' },
  { id: 'tmp3', fen: 'Q7/8/8/8/8/8/7k/4K3 w - - 0 1', side: 'w', par: 3, rating: 1000, gameUrl: '' },
];

export function puzzleFor(n: number): Puzzle {
  return POOL[n % POOL.length]!;
}
