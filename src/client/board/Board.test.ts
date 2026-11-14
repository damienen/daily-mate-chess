import { describe, expect, it } from 'vitest';
import { parseFenBoard } from '../../shared/fen';
import { cellOf, DRAG_THRESHOLD, isDrag, pieceCode, pieceName, squareAt, squareFromPoint } from './squares';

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

  it('finds the square under a point in both orientations', () => {
    const rect = { left: 10, top: 20, width: 320, height: 320 }; // 40 px squares
    expect(squareFromPoint(10, 20, rect, 'w')).toBe('a8');
    expect(squareFromPoint(329.9, 339.9, rect, 'w')).toBe('h1');
    expect(squareFromPoint(10, 339.9, rect, 'w')).toBe('a1');
    expect(squareFromPoint(329.9, 20, rect, 'w')).toBe('h8');
    expect(squareFromPoint(10, 20, rect, 'b')).toBe('h1');
    expect(squareFromPoint(329.9, 339.9, rect, 'b')).toBe('a8');
    expect(squareFromPoint(10 + 4.5 * 40, 20 + 4.5 * 40, rect, 'w')).toBe('e4');
    expect(squareFromPoint(10 + 4.5 * 40, 20 + 4.5 * 40, rect, 'b')).toBe('d5');
  });

  it('returns null just outside the board', () => {
    const rect = { left: 10, top: 20, width: 320, height: 320 };
    expect(squareFromPoint(9.9, 100, rect, 'w')).toBeNull();
    expect(squareFromPoint(330, 100, rect, 'w')).toBeNull();
    expect(squareFromPoint(100, 19.9, rect, 'b')).toBeNull();
    expect(squareFromPoint(100, 340, rect, 'b')).toBeNull();
  });

  it('starts a drag only past the threshold', () => {
    expect(isDrag(0, 0)).toBe(false);
    expect(isDrag(DRAG_THRESHOLD, 0)).toBe(false);
    expect(isDrag(3, 5)).toBe(false); // 5.83 px
    expect(isDrag(0, -DRAG_THRESHOLD - 0.1)).toBe(true);
    expect(isDrag(5, 5)).toBe(true); // 7.07 px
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
