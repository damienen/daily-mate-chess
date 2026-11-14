import './board.css';
import { createParts, usePart, usePrimitive } from '@ui-sdk/react/primitive';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { chessboard } from './chessboard';
import { Coords, Piece } from './Piece';
import { cellOf, pieceCode, squareAt } from './squares';

type Props = {
  // Position to show. Update it in the same render as `lastMove`, or the slide is skipped or wrong.
  fen: string;
  // Side at the bottom; also the side whose pieces can be selected.
  orientation: Side;
  interactive: boolean;
  // Target squares for a piece. Pass a memoised function (useCallback keyed on the position).
  legalTargets: (from: string) => string[];
  // A tap or drop on a legal target. Promotion is the caller's job.
  onMove: (from: string, to: string) => void;
  // Move that produced `fen`; its piece slides in when `fen` changes. Update together with `fen`.
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  // Bump to shake the board (e.g. on an illegal tap).
  shake: number;
  // A tap (or drop), with a piece selected, on a square that is neither a legal target nor one of the player's pieces.
  onIllegalTap?: (square: string) => void;
};

const { Row, Cell } = createParts(chessboard, { row: 'div', cell: 'div' });

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

// Controlled board: the caller owns the position and the rules; behaviour lives in `chessboard.ts`.
// Layout: `.board` is width 100% (max 560 px), square, so its parent needs a definite width,
// and at least 4 px of space around it for the outer rule (an outline that takes no layout space).
export function Board({ fen, orientation, interactive, legalTargets, onMove, lastMove, checkSquare, shake, onIllegalTap }: Props) {
  const handle = usePrimitive(chessboard, {
    fen,
    orientation,
    interactive,
    legalTargets,
    onMove,
    lastMove,
    checkSquare,
    ...(onIllegalTap && { onIllegalTap }),
  });
  const ref = useRef<HTMLDivElement>(null);
  const cells = parseFenBoard(fen);

  // Slide the piece that just arrived from its origin square: only when the position changed in this commit
  // (not on first mount or a re-orientation), it is consistent with that move, and it wasn't dropped there.
  const from = lastMove?.from;
  const to = lastMove?.to;
  const prevFen = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    const drop = handle.api.lastDrop();
    if (prev === null || prev === fen || !from || !to || reducedMotion()) return;
    if (drop?.from === from && drop.to === to) return;
    const now = parseFenBoard(fen);
    const at = (sq: string) => {
      const { col, row } = cellOf(sq, 'w');
      return now[row * 8 + col] ?? null;
    };
    if (at(from) !== null || at(to) === null) return;
    const el = ref.current?.querySelector(`[data-square="${to}"] .piece`);
    if (!el) return;
    const a = cellOf(from, orientation);
    const b = cellOf(to, orientation);
    const start = `translate(${(a.col - b.col) * 100}%, ${(a.row - b.row) * 100}%)`;
    el.animate([{ transform: start, zIndex: 2 }, { transform: 'none', zIndex: 2 }], { duration: 150, easing: 'cubic-bezier(.2,.7,.3,1)' });
  }, [fen, from, to, orientation, handle]);
  // A drop counts only for the commit it caused; a promotion drop then slides from the origin like a tap move.
  useLayoutEffect(() => {
    handle.api.clearDrop();
  });

  useEffect(() => {
    if (!shake || reducedMotion()) return;
    ref.current?.animate(
      [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280, easing: 'ease-out' },
    );
  }, [shake]);

  return usePart(
    handle,
    'root',
    {},
    {
      ref,
      className: 'board',
      'aria-label': 'Chess board',
      children: ROWS.map((row) => (
        <Row key={row} className="board-row">
          {ROWS.map((col) => {
            const i = row * 8 + col;
            const square = squareAt(i, orientation);
            const piece = cells[orientation === 'w' ? i : 63 - i];
            return (
              <Cell key={square} value={square} row={row} col={col} data-square={square} className={(col + row) % 2 ? 'sq dark' : 'sq'}>
                {piece && <Piece code={pieceCode(piece)} />}
                <Coords square={square} col={col} row={row} />
              </Cell>
            );
          })}
        </Row>
      )),
    },
    'div',
  );
}
