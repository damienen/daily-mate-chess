import './board.css';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { Coords, Piece } from './Piece';
import { cellOf, isDrag, pieceCode, pieceName, squareAt, squareFromPoint } from './squares';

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
  /** A tap (or drop), with a piece selected, on a square that is neither a legal target nor one of the player's pieces. */
  onIllegalTap?: (square: string) => void;
};

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A press on one of the player's pieces; `el` is set once it has moved far enough to be a drag. */
type Drag = {
  id: number;
  from: string;
  x0: number;
  y0: number;
  cx: number; // centre of the origin square, client px
  cy: number;
  lift: number;
  wasSelected: boolean;
  el: HTMLElement | null;
  shift: string; // the piece's current transform
};

/** Puts a dragged piece back on its square, with a short slide home when `snapBack`. */
function stopDrag(d: Drag | null, board: HTMLElement | null, snapBack: boolean) {
  if (!d) return;
  if (board?.hasPointerCapture(d.id)) board.releasePointerCapture(d.id);
  board?.classList.remove('dragging');
  const el = d.el;
  if (!el) return;
  el.classList.remove('dragging');
  el.style.transform = '';
  if (!snapBack) return;
  el.classList.add('moving');
  const anim = el.animate([{ transform: d.shift }, { transform: 'none' }], { duration: 150, easing: 'cubic-bezier(.2,.7,.3,1)' });
  anim.onfinish = anim.oncancel = () => el.classList.remove('moving');
}

/**
 * Controlled board: the caller owns the position and the rules. Tap a piece, then tap a target, or drag it there.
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

  // Drag: a press on one of the player's pieces selects it (as a tap would); moving past the threshold picks
  // it up. The piece follows the pointer through an inline transform, so a move costs no React render; only
  // the square under the pointer is state. Every other press (and keyboard activation) goes through `tap`.
  const drag = useRef<Drag | null>(null);
  const [over, setOver] = useState<{ fen: string; square: string | null } | null>(null);
  const overSq = interactive && over?.fen === fen ? over.square : null;
  const skipClickUntil = useRef(0); // the click that follows a pointer press this board already handled
  const dropped = useRef<{ from: string; to: string } | null>(null); // a drop: that piece is already there

  const pointAt = (e: React.PointerEvent) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const rect = { left: r.left + el.clientLeft, top: r.top + el.clientTop, width: el.clientWidth, height: el.clientHeight };
    return { square: squareFromPoint(e.clientX, e.clientY, rect, orientation), size: rect.width / 8 };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive || drag.current || !e.isPrimary || e.button !== 0) return;
    const { square } = pointAt(e);
    if (!square || !isOwn(pieceOn(square))) return; // not a piece of ours: the click is a plain tap
    const cell = ref.current!.querySelector<HTMLElement>(`[data-sq="${square}"]`)!.getBoundingClientRect();
    drag.current = {
      id: e.pointerId,
      from: square,
      x0: e.clientX,
      y0: e.clientY,
      cx: cell.left + cell.width / 2,
      cy: cell.top + cell.height / 2,
      lift: e.pointerType === 'touch' ? cell.height / 2 : 0, // keep the piece clear of the finger
      wasSelected: square === selected,
      el: null,
      shift: '',
    };
    if (square !== selected) setSel({ fen, square });
    try {
      ref.current!.setPointerCapture(e.pointerId);
    } catch {
      // Capture can be refused (pointer already released); the drag still works while over the board.
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    if (!d.el) {
      if (!isDrag(e.clientX - d.x0, e.clientY - d.y0)) return;
      d.el = ref.current!.querySelector<HTMLElement>(`[data-sq="${d.from}"] .piece`);
      d.el?.classList.add('dragging');
      ref.current!.classList.add('dragging');
    }
    d.shift = `translate(${e.clientX - d.cx}px, ${e.clientY - d.cy - d.lift}px)`;
    if (d.el) d.el.style.transform = d.shift;
    const { square } = pointAt(e);
    if (square !== overSq) setOver({ fen, square });
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    skipClickUntil.current = e.timeStamp + 500;
    if (!d.el) {
      endDrag(false);
      if (d.wasSelected) tap(d.from); // a tap on the selected piece puts it down, as before
      return;
    }
    const { square } = pointAt(e);
    if (square === d.from) return endDrag(false); // put back: stays selected, so tap-tap carries on
    if (square && legalTargets(d.from).includes(square)) {
      endDrag(false);
      dropped.current = { from: d.from, to: square };
      setSel(null);
      onMove(d.from, square);
      return;
    }
    endDrag(true);
    if (square && !isOwn(pieceOn(square))) onIllegalTap?.(square); // off the board: a silent cancel
  };

  const onPointerCancel = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) endDrag(false);
  };

  function endDrag(snapBack: boolean) {
    const d = drag.current;
    drag.current = null;
    setOver(null);
    stopDrag(d, ref.current, snapBack && !reducedMotion());
  }

  // A new position or a board that stops taking moves drops whatever is in hand, silently.
  useLayoutEffect(() => {
    const d = drag.current;
    drag.current = null;
    stopDrag(d, ref.current, false);
  }, [fen, interactive]);

  // Slide the piece that just arrived from its origin square: only when the position changed in this
  // commit (not on first mount or a re-orientation) and it is consistent with that move.
  const from = lastMove?.from;
  const to = lastMove?.to;
  const prevFen = useRef<string | null>(null);
  useLayoutEffect(() => {
    const prev = prevFen.current;
    prevFen.current = fen;
    if (prev === null || prev === fen || !from || !to || reducedMotion()) return;
    if (dropped.current?.from === from && dropped.current.to === to) return; // dragged there: no slide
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
  // A drop counts only for the commit it caused; a promotion drop then slides from the origin like a tap move.
  useLayoutEffect(() => {
    dropped.current = null;
  });

  // A short horizontal shake each time the caller bumps `shake`.
  useEffect(() => {
    if (!shake || reducedMotion()) return;
    ref.current?.animate(
      [0, -6, 5, -3, 2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
      { duration: 280, easing: 'ease-out' },
    );
  }, [shake]);

  return (
    <div
      ref={ref}
      className={interactive ? 'board live' : 'board'}
      role="group"
      aria-label="Chess board"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onContextMenu={interactive ? (e) => e.preventDefault() : undefined}
    >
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
        if (target && square === overSq) cls.push('over');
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
            onClick={(e) => {
              // Keyboard and assistive clicks (detail 0) always count; a pointer's own click was handled above.
              if (e.detail && (drag.current || e.timeStamp < skipClickUntil.current)) return;
              tap(square);
            }}
          >
            {piece && <Piece code={pieceCode(piece)} />}
            <Coords square={square} col={col} row={row} />
          </button>
        );
      })}
    </div>
  );
}
