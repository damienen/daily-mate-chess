import './board.css';
import { createParts, usePart, usePrimitive } from '@ui-sdk/react/primitive';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { chessboard, EASE, pieceAt, reducedMotion, SLIDE_MS } from './chessboard';
import { Coords, Piece, SRC } from './Piece';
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

  // Animate the move that produced this position: only when the position changed in this commit (not on first
  // mount or a re-orientation) and it is consistent with that move. Transforms and opacity only.
  const from = lastMove?.from;
  const to = lastMove?.to;
  const prevFen = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    const drop = handle.api.lastDrop();
    if (prev === null || prev === fen || !from || !to || reducedMotion()) return;
    const now = parseFenBoard(fen);
    const moved = pieceAt(now, to);
    if (pieceAt(now, from) !== null || moved === null) return;
    const cell = (sq: string) => ref.current?.querySelector<HTMLElement>(`[data-square="${sq}"]`);
    const running: (Animation | undefined)[] = [];
    // `start` is where the piece comes from; by default its origin square.
    const slide = (a: string, b: string, start?: string) => {
      const p = cellOf(a, orientation);
      const q = cellOf(b, orientation);
      running.push(
        cell(b)
          ?.querySelector('.piece:last-of-type')
          ?.animate(
            [{ transform: start ?? `translate(${(p.col - q.col) * 100}%, ${(p.row - q.row) * 100}%)`, zIndex: 2 }, { transform: 'none', zIndex: 2 }],
            { duration: start ? 140 : SLIDE_MS, easing: EASE },
          ),
      );
    };
    // A captured piece fades out under the one that takes it. En passant takes the pawn beside the origin square.
    const before = parseFenBoard(prev);
    const passant = moved.toLowerCase() === 'p' && from[0] !== to[0] && pieceAt(before, to) === null;
    const takenAt = passant ? to[0]! + from[1]! : to;
    const taken = pieceAt(before, takenAt);
    const target = cell(takenAt);
    if (taken && target) {
      const ghost = Object.assign(new Image(), { src: SRC[pieceCode(taken)] ?? '', className: 'piece', alt: '' });
      target.prepend(ghost);
      const done = () => ghost.remove();
      const fade = ghost.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.8)' }], { duration: SLIDE_MS, easing: 'ease-out' });
      fade.finished.then(done, done);
      running.push(fade);
    }
    // A dropped piece is already on its square: it only settles from where it was let go.
    const dropped = drop?.from === from && drop.to === to;
    slide(from, to, dropped ? `translate(${drop.dx}px, ${drop.dy}px) scale(1.1)` : undefined);
    // Castling: the rook crosses too.
    if (moved.toLowerCase() === 'k' && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) {
      const short = to[0] === 'g';
      slide((short ? 'h' : 'a') + to[1], (short ? 'f' : 'd') + to[1]);
    }
    // A new position (a quick restart, the next move) ends what is still moving, so nothing lands on the wrong piece.
    return () => running.forEach((a) => a?.cancel());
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
