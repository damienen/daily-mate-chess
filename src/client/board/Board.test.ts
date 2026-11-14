import { describe, expect, it } from 'vitest';
import { parseFenBoard } from '../../shared/fen';
import { cellOf, pieceCode, pieceName, squareAt } from './squares';

describe('board squares', () => {
  it('maps screen cells to squares for white', () => {
    expect(squareAt(0, 'w')).toBe('a8');
    expect(squareAt(7, 'w')).toBe('h8');
    expect(squareAt(56, 'w')).toBe('a1');
    expect(squareAt(63, 'w')).toBe('h1');
  });

  it('maps screen cells to squares for black (board turned round)', () => {
    expect(squareAt(0, 'b')).toBe('h1');
    expect(squareAt(7, 'b')).toBe('a1');
    expect(squareAt(56, 'b')).toBe('h8');
    expect(squareAt(63, 'b')).toBe('a8');
  });

  it('cellOf inverts squareAt in both orientations', () => {
    for (const side of ['w', 'b'] as const)
      for (let i = 0; i < 64; i++) {
        const { col, row } = cellOf(squareAt(i, side), side);
        expect(row * 8 + col).toBe(i);
      }
  });

  it('lines up with parseFenBoard order', () => {
    const cells = parseFenBoard('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    const { col, row } = cellOf('e4', 'w');
    expect(cells[row * 8 + col]).toBe('P');
    expect(cells[squareIndex('e8')]).toBe('k');
  });

  it('names pieces', () => {
    expect(pieceCode('N')).toBe('wN');
    expect(pieceCode('q')).toBe('bQ');
    expect(pieceName('N')).toBe('white knight');
    expect(pieceName('k')).toBe('black king');
  });
});

function squareIndex(sq: string) {
  const { col, row } = cellOf(sq, 'w');
  return row * 8 + col;
}
