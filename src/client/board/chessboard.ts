import { bindDrag, byCell, createGridFocus, definePrimitive, selects, type GridCell, type PropSpec } from '@ui-sdk/core';
import { parseFenBoard } from '../../shared/fen';
import type { Side } from '../../shared/types';
import { cellOf, DRAG_THRESHOLD, pieceName, squareAt, squareFromPoint } from './squares';

type Move = { from: string; to: string };

export type ChessboardOptions = {
  fen: string;
  orientation: Side;
  interactive: boolean;
  legalTargets: (from: string) => string[];
  onMove: (from: string, to: string) => void;
  onIllegalTap?: (square: string) => void;
  lastMove: Move | null;
  checkSquare: string | null;
};

type CellProps = { value: string; row: number; col: number };

const view = (o: ChessboardOptions) => ({
  fen: o.fen,
  board: parseFenBoard(o.fen),
  orientation: o.orientation,
  interactive: o.interactive,
  lastMove: o.lastMove,
  checkSquare: o.checkSquare,
});
type View = ReturnType<typeof view>;

const pieceAt = (s: View, square: string) => {
  const { col, row } = cellOf(square, 'w');
  return s.board[row * 8 + col] ?? null;
};
const isOwn = (s: View, square: string) => {
  const p = pieceAt(s, square);
  return p !== null && (p === p.toUpperCase() ? 'w' : 'b') === s.orientation;
};

function firstMovable(o: ChessboardOptions): GridCell | null {
  const s = view(o);
  for (let i = 0; i < 64; i++) {
    const square = squareAt(i, o.orientation);
    if (isOwn(s, square) && o.legalTargets(square).length) return { row: Math.floor(i / 8), col: i % 8 };
  }
  return null;
}

type Selection = { fen: string; square: string; targets: string[] };
type Drag = { fen: string; from: string; over: string | null; lifted: boolean };
type State = View & { active: GridCell | null; selection: Selection | null; drag: Drag | null };

// A selection or a drag belongs to the position it started in, so a new FEN (or a board that stops taking
// moves) drops it without a write.
const selectionOf = (s: State) => (s.interactive && s.selection?.fen === s.fen ? s.selection : null);
const dragOf = (s: State) => (s.interactive && s.drag?.fen === s.fen ? s.drag : null);

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const EASE = 'cubic-bezier(.2,.7,.3,1)';

const defined = definePrimitive({
  name: 'chessboard',
  options: {
    fen: 'string',
    orientation: 'string',
    interactive: 'boolean',
    legalTargets: 'action',
    onMove: 'callback',
    onIllegalTap: 'callback',
    lastMove: 'value',
    checkSquare: 'value',
  },
  state: (o: ChessboardOptions): State => ({ ...view(o), active: firstMovable(o), selection: null, drag: null }),
  sync: view,
  api: (context) => {
    const { store, options } = context;
    const grid = createGridFocus(context, { key: 'active', rows: () => 8, cols: () => 8 });

    const selectSquare = (square: string) =>
      store.set({ selection: { fen: store.get().fen, square, targets: options().legalTargets(square) } });
    const clear = () => store.set({ selection: null });

    function tap(square: string) {
      const s = store.get();
      if (!s.interactive) return;
      const sel = selectionOf(s);
      if (sel?.targets.includes(square)) {
        clear();
        options().onMove(sel.square, square);
      } else if (isOwn(s, square) && square !== sel?.square) {
        selectSquare(square);
      } else {
        if (sel && !isOwn(s, square)) options().onIllegalTap?.(square);
        clear();
      }
    }

    // Pointer presses on the player's pieces are handled here, from down to up; the click that follows
    // one is skipped. Clicks with no pointer (keyboard, screen readers: detail 0) always count.
    let skipClick = { square: '', until: 0 };
    let drop: Move | null = null;
    let stop: (() => void) | undefined;
    let dragged: HTMLElement | undefined;
    let dragFen: string | null = null; // the position the piece in hand was picked up in
    context.onDestroy(() => stop?.());

    const shift = (el: HTMLElement) =>
      `translate(${el.style.getPropertyValue('--drag-x')}, ${el.style.getPropertyValue('--drag-y')})`;

    function endDrag(snapBack: boolean, write = true) {
      stop?.();
      stop = undefined;
      dragFen = null;
      const el = dragged;
      dragged = undefined;
      if (write && store.get().drag) store.set({ drag: null });
      if (!el) return;
      const from = shift(el);
      el.style.removeProperty('--drag-x');
      el.style.removeProperty('--drag-y');
      if (snapBack && !reducedMotion())
        el.querySelector('.piece')?.animate([{ transform: from, zIndex: 2 }, { transform: 'none', zIndex: 2 }], {
          duration: 150,
          easing: EASE,
        });
    }

    context.onOptions((o) => {
      if (!stop || (o.fen === dragFen && o.interactive)) return;
      endDrag(false, false); // this runs while the adapter renders: the stale drag is ignored, and cleared after
      queueMicrotask(() => store.set({ drag: null }));
    });

    return {
      grid,
      tap,
      // The move a drop just made: its piece is already there, so it must not slide in.
      lastDrop: () => drop,
      clearDrop: () => {
        drop = null;
      },
      select(square: string) {
        const s = store.get();
        if (!s.interactive || !isOwn(s, square)) return false;
        selectSquare(square);
        return true;
      },
      move(from: string, to: string) {
        const s = store.get();
        if (!s.interactive || !isOwn(s, from) || !options().legalTargets(from).includes(to)) return false;
        clear();
        options().onMove(from, to);
        return true;
      },
      click(cell: CellProps, event: Event | undefined) {
        const square = cell.value;
        const e = event as MouseEvent | undefined;
        if (!e?.detail) store.set({ active: { row: cell.row, col: cell.col } }); // a screen reader's click
        if (e?.detail && (stop || (square === skipClick.square && e.timeStamp < skipClick.until))) return;
        tap(square);
      },
      keydown(event: KeyboardEvent, square: string) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (!event.repeat) tap(square);
          return;
        }
        grid.keydown(event);
      },
      pointerdown(event: PointerEvent, cell: CellProps, el: HTMLElement) {
        // Chrome quirk: grid.focus() here runs before mousedown, so Chrome counts it as a script focus and draws
        // the keyboard focus ring on every tap. The browser focuses the cell itself; we only move the tab stop,
        // by writing createGridFocus's state key (not a documented API; Board.drag.test.tsx pins it).
        if (event.isPrimary) store.set({ active: { row: cell.row, col: cell.col } });
        const s = store.get();
        const square = cell.value;
        if (!s.interactive || stop || !event.isPrimary || event.button !== 0 || !isOwn(s, square)) return;
        const wasSelected = selectionOf(s)?.square === square;
        if (!wasSelected) selectSquare(square);
        const root = context.element('root')!;
        const box = el.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        const lift = event.pointerType === 'touch' ? box.height / 2 : 0; // keep the piece clear of the finger
        const at = (e: PointerEvent) => {
          const r = root.getBoundingClientRect();
          const area = { left: r.left + root.clientLeft, top: r.top + root.clientTop, width: root.clientWidth, height: root.clientHeight };
          return squareFromPoint(e.clientX, e.clientY, area, s.orientation);
        };
        const fen = s.fen;
        dragFen = fen;
        store.set({ drag: { fen, from: square, over: null, lifted: false } });
        stop = bindDrag(el, event, {
          threshold: DRAG_THRESHOLD,
          cancelOnEscape: true,
          onStart: () => {
            dragged = el;
            store.set({ drag: { fen, from: square, over: null, lifted: true } });
          },
          onMove: ({ x, y, event: e }) => {
            el.style.setProperty('--drag-x', `${x - cx}px`);
            el.style.setProperty('--drag-y', `${y - cy - lift}px`);
            const over = at(e);
            if (over !== store.get().drag?.over) store.set({ drag: { fen, from: square, over, lifted: true } });
          },
          onEnd: (e, canceled) => {
            skipClick = { square, until: e.timeStamp + 500 };
            const lifted = dragged !== undefined;
            if (canceled || !lifted) {
              endDrag(false);
              if (!canceled && wasSelected) tap(square); // a press on the selected piece puts it down
              return;
            }
            const to = at(e);
            if (to === square) return endDrag(false); // put back: stays selected, so tap-tap carries on
            if (to && selectionOf(store.get())?.targets.includes(to)) {
              endDrag(false);
              drop = { from: square, to };
              clear();
              options().onMove(square, to);
              return;
            }
            endDrag(true);
            if (to && !isOwn(store.get(), to)) options().onIllegalTap?.(to); // off the board: a silent cancel
          },
        });
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: 'grid',
      keys: { none: 'Focus stays on a cell, whose keydown handles them.' },
      attrs: (state) => ({
        'aria-multiselectable': 'false',
        'data-interactive': state.interactive ? '' : undefined,
        'data-dragging': dragOf(state)?.lifted ? '' : undefined,
      }),
      on: {
        contextmenu: (event, { store }) => {
          if (store.get().interactive) event.preventDefault();
        },
      },
    }),
    row: slot({ role: 'row' }),
    cell: slot<CellProps>({
      props: { value: 'string', row: 'number', col: 'number' },
      role: 'gridcell',
      focus: 'roving',
      selects: selects({ active: byCell }),
      keys: ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End', 'mod+Home', 'mod+End', 'PageUp', 'PageDown', 'Enter', ' '],
      attrs: (state, { props, api }) => {
        const square = props.value;
        const piece = pieceAt(state, square);
        const sel = selectionOf(state);
        const drag = dragOf(state);
        const target = sel?.targets.includes(square) ?? false;
        const last = state.lastMove?.from === square || state.lastMove?.to === square;
        const check = state.checkSquare === square;
        let label = `${square}, ${piece ? pieceName(piece) : 'empty'}`;
        if (check) label += ', in check';
        if (last) label += ', last move';
        if (target) label += piece ? ', can capture' : ', can move here';
        return {
          tabindex: api.grid.tabIndex(state, props),
          'aria-label': label,
          'aria-selected': state.interactive ? String(sel?.square === square) : undefined,
          'aria-disabled': state.interactive ? undefined : 'true',
          'data-own': state.interactive && isOwn(state, square) ? '' : undefined,
          'data-selected': sel?.square === square ? '' : undefined,
          'data-target': target ? (piece ? 'capture' : 'move') : undefined,
          'data-over': target && drag?.over === square ? '' : undefined,
          'data-dragging': drag?.lifted && drag.from === square ? '' : undefined,
          'data-last': last ? '' : undefined,
          'data-check': check ? '' : undefined,
        };
      },
      press: ({ props, api }, event) => api.click(props, event),
      on: {
        keydown: (event, { props, api }) => api.keydown(event as KeyboardEvent, props.value),
        pointerdown: (event, { props, api, el }) => api.pointerdown(event as PointerEvent, props, el as HTMLElement),
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
  agent: { actions: ['select', 'move'] },
});

// Two gaps in @ui-sdk/core 0.1.0-beta.1 types: definePrimitive types `options` as possibly undefined, which
// `Primitive` rejects under exactOptionalPropertyTypes; and the inferred type names SlotProps, which isn't
// exported, so declaration emit fails (TS2883). @internal (stripInternal) keeps it out of the unused .d.ts.
/** @internal */
export const chessboard = defined as typeof defined & { options: Record<string, PropSpec> };
