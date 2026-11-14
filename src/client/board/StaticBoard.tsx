import './board.css';
import { sideName } from '../../shared/daily';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { Coords, Piece } from './Piece';
import { pieceCode, squareAt } from './squares';

/** The board as a picture: no rules library, no interaction. For the feed splash. */
export function StaticBoard({ fen, orientation }: { fen: string; orientation: Side }) {
  const cells = parseFenBoard(fen);
  return (
    <div className="board" role="img" aria-label={`Chess position, ${sideName(orientation).toLowerCase()} at the bottom`}>
      {Array.from({ length: 64 }, (_, i) => {
        const square = squareAt(i, orientation);
        const piece = cells[orientation === 'w' ? i : 63 - i];
        const col = i % 8;
        const row = Math.floor(i / 8);
        return (
          <div key={square} className={(col + row) % 2 ? 'sq dark' : 'sq'}>
            {piece && <Piece code={pieceCode(piece)} />}
            <Coords square={square} col={col} row={row} />
          </div>
        );
      })}
    </div>
  );
}
