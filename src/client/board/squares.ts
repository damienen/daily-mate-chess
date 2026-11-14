import type { Side } from '../../shared/types';

const FILES = 'abcdefgh';
const NAMES: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' };

/** Square name of the `i`-th cell on screen (0 = top-left, row-major) for the given orientation. */
export function squareAt(i: number, orientation: Side): string {
  const idx = orientation === 'w' ? i : 63 - i; // index into parseFenBoard's a8..h1 order
  return FILES[idx % 8]! + (8 - Math.floor(idx / 8));
}

/** On-screen column and row (0..7) of a square for the given orientation. */
export function cellOf(square: string, orientation: Side): { col: number; row: number } {
  const file = FILES.indexOf(square[0]!);
  const rank = Number(square[1]);
  return orientation === 'w' ? { col: file, row: 8 - rank } : { col: 7 - file, row: rank - 1 };
}

/** 'N' -> 'wN', 'q' -> 'bQ': the piece's SVG name. */
export function pieceCode(fenChar: string): string {
  return (fenChar === fenChar.toUpperCase() ? 'w' : 'b') + fenChar.toUpperCase();
}

/** 'N' -> 'white knight'. */
export function pieceName(fenChar: string): string {
  return (fenChar === fenChar.toUpperCase() ? 'white ' : 'black ') + NAMES[fenChar.toLowerCase()];
}
