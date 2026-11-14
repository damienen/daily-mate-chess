import './board.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { Coords, Piece } from './Piece';
import { cellOf, pieceCode, pieceName, squareAt } from './squares';

type Props = {
  fen: string;
  orientation: Side;
  interactive: boolean;
  legalTargets: (from: string) => string[];
  onMove: (from: string, to: string) => void;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  shake: number;
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Controlled board: the caller owns the position and the rules. Tap a piece, then tap a target. */
export function Board({ fen, orientation, interactive, legalTargets, onMove, lastMove, checkSquare, shake }: Props) {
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
      setSel(null);
    }
  };

  // Slide the piece that just arrived from its origin square.
  const from = lastMove?.from;
  const to = lastMove?.to;
  useLayoutEffect(() => {
    if (!from || !to || reducedMotion()) return;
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
  }, [from, to, orientation]);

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
        if (square === selected) label += ', selected';
        if (target) label += piece ? ', can capture' : ', can move here';
        return (
          <button
            key={square}
            type="button"
            data-sq={square}
            className={cls.join(' ')}
            aria-label={label}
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
