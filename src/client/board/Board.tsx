import './board.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { Coords, Piece } from './Piece';
import { cellOf, pieceCode, pieceName, squareAt } from './squares';

type Props = {
  /** Position to show. Update it in the same render as `lastMove`, or the slide is skipped or wrong. */
  fen: string;
  /** Side at the bottom; also the side whose pieces can be selected. */
  orientation: Side;
  interactive: boolean;
  /** Target squares for a piece. Pass a memoised function (useCallback keyed on the position): it is a memo dependency. */
  legalTargets: (from: string) => string[];
  /** Called on a tap of a legal target. Promotion is the caller's job. */
  onMove: (from: string, to: string) => void;
  /** Move that produced `fen`; its piece slides in when `fen` changes. Update together with `fen`. */
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  /** Bump to shake the board (e.g. on an illegal tap). */
  shake: number;
  /** A tap, with a piece selected, on a square that is neither a legal target nor one of the player's pieces. */
  onIllegalTap?: (square: string) => void;
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Controlled board: the caller owns the position and the rules. Tap a piece, then tap a target.
 * Layout: `.board` is width 100% (max 560 px), square, so its parent needs a definite width,
 * and at least 4 px of space around it for the outer rule (an outline that takes no layout space).
 */
export function Board({ fen, orientation, interactive, legalTargets, onMove, lastMove, checkSquare, shake, onIllegalTap }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const cells = parseFenBoard(fen);
  // A selection belongs to the position it was made in, so a new FEN clears it without an effect.
  const [sel, setSel] = useState<{ fen: string; square: string } | null>(null);
  const selected = interactive && sel?.fen === fen ? sel.square : null;
  const targets = useMemo(() => (selected ? legalTargets(selected) : []), [selected, legalTargets]);

  const pieceOn = (square: string) => {
    const { col, row } = cellOf(square, 'w');
    return cells[row * 8 + col] ?? null;
  };
  const isOwn = (p: string | null) => p !== null && (p === p.toUpperCase() ? 'w' : 'b') === orientation;

  const tap = (square: string) => {
    if (!interactive) return;
    if (selected && targets.includes(square)) {
      setSel(null);
      onMove(selected, square);
    } else if (isOwn(pieceOn(square)) && square !== selected) {
      setSel({ fen, square });
    } else {
      if (selected && !isOwn(pieceOn(square))) onIllegalTap?.(square);
      setSel(null);
    }
  };

  // Slide the piece that just arrived from its origin square: only when the position changed in this
  // commit (not on first mount or a re-orientation) and it is consistent with that move.
  const from = lastMove?.from;
  const to = lastMove?.to;
  const prevFen = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    if (prev === null || prev === fen || !from || !to || reducedMotion()) return;
    const now = parseFenBoard(fen);
    const at = (sq: string) => {
      const { col, row } = cellOf(sq, 'w');
      return now[row * 8 + col] ?? null;
    };
    if (at(from) !== null || at(to) === null) return;
    const el = ref.current?.querySelector<HTMLElement>(`[data-sq="${to}"] .piece`);
    if (!el) return;
    const a = cellOf(from, orientation);
    const b = cellOf(to, orientation);
    el.classList.add('moving');
    const anim = el.animate(
      [{ transform: `translate(${(a.col - b.col) * 100}%, ${(a.row - b.row) * 100}%)` }, { transform: 'none' }],
      { duration: 150, easing: 'cubic-bezier(.2,.7,.3,1)' },
    );
    anim.onfinish = anim.oncancel = () => el.classList.remove('moving');
  }, [fen, from, to, orientation]);

  // A short horizontal shake each time the caller bumps `shake`.
  useEffect(() => {
    if (!shake || reducedMotion()) return;
    ref.current?.animate(
      [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280, easing: 'ease-out' },
    );
  }, [shake]);

  return (
    <div ref={ref} className="board" role="group" aria-label="Chess board">
      {Array.from({ length: 64 }, (_, i) => {
        const square = squareAt(i, orientation);
        const piece = pieceOn(square);
        const col = i % 8;
        const row = Math.floor(i / 8);
        const target = targets.includes(square);
        const cls = ['sq'];
        if ((col + row) % 2) cls.push('dark');
        if (square === from || square === to) cls.push('last');
        if (square === checkSquare) cls.push('check');
        if (square === selected) cls.push('selected');
        if (target) cls.push(piece ? 'target capture' : 'target');
        if (interactive && isOwn(piece)) cls.push('own');
        let label = `${square}, ${piece ? pieceName(piece) : 'empty'}`;
        if (square === checkSquare) label += ', in check';
        if (square === from || square === to) label += ', last move';
        if (target) label += piece ? ', can capture' : ', can move here';
        return (
          <button
            key={square}
            type="button"
            data-sq={square}
            className={cls.join(' ')}
            aria-label={label}
            aria-pressed={interactive ? square === selected : undefined}
            aria-disabled={!interactive || undefined}
            onClick={() => tap(square)}
          >
            {piece && <Piece code={pieceCode(piece)} />}
            <Coords square={square} col={col} row={row} />
          </button>
        );
      })}
    </div>
  );
}
