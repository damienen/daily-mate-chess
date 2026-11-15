import wK from './pieces/wK.svg';
import wQ from './pieces/wQ.svg';
import wR from './pieces/wR.svg';
import wB from './pieces/wB.svg';
import wN from './pieces/wN.svg';
import wP from './pieces/wP.svg';
import bK from './pieces/bK.svg';
import bQ from './pieces/bQ.svg';
import bR from './pieces/bR.svg';
import bB from './pieces/bB.svg';
import bN from './pieces/bN.svg';
import bP from './pieces/bP.svg';

// Each SVG is under Vite's 4 KB inline limit, so these are data URLs: no requests, crisp at any size.
export const SRC: Record<string, string> = { wK, wQ, wR, wB, wN, wP, bK, bQ, bR, bB, bN, bP };

/** A cburnett piece, by code like 'wN'. Decorative: the square's label names it. */
export function Piece({ code }: { code: string }) {
  return <img className="piece" src={SRC[code]} alt="" draggable={false} />;
}

/** Edge coordinates for the cell at screen (col,row): rank on the left file, file on the bottom rank. */
export function Coords({ square, col, row }: { square: string; col: number; row: number }) {
  return (
    <>
      {col === 0 && <span className="coord rank" aria-hidden="true">{square[1]}</span>}
      {row === 7 && <span className="coord file" aria-hidden="true">{square[0]}</span>}
    </>
  );
}
