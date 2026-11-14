// @vitest-environment jsdom
import '../test/dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';
import { legalTargets } from '../game/core';
import { Board } from './Board';

const START = '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27';
const AFTER = '6nr/pk3p1p/2p5/Qp6/2N5/2P1P3/4KPqP/8 w - - 2 28'; // 27. Qa5+ Kb7

function setup(fen = START) {
  const onMove = vi.fn();
  const onIllegalTap = vi.fn();
  const props = (f: string, lastMove: { from: string; to: string } | null = null) => ({
    fen: f,
    orientation: 'w' as const,
    interactive: true,
    legalTargets: (from: string) => legalTargets(f, from),
    onMove,
    onIllegalTap,
    lastMove,
    checkSquare: null,
    shake: 0,
  });
  const view = render(<Board {...props(fen)} />);
  return { ...view, onMove, onIllegalTap, props };
}

const cell = (name: string) => screen.getByRole('gridcell', { name: new RegExp(`^${name},`) });

test('the board is a named grid, one tab stop, cells named by square and piece', () => {
  setup();
  const grid = screen.getByRole('grid', { name: 'Chess board' });
  expect(screen.getAllByRole('row')).toHaveLength(8);
  expect(screen.getAllByRole('gridcell')).toHaveLength(64);
  expect([...grid.querySelectorAll('[tabindex="0"]')]).toEqual([cell('b4')]);
  expect(cell('a6').getAttribute('aria-label')).toBe('a6, black king');
  expect(cell('d5').getAttribute('aria-label')).toBe('d5, empty');
});

test('keyboard focus stays on its square while the position changes under it', async () => {
  const user = userEvent.setup();
  const { rerender, onMove, props } = setup();
  await user.tab();
  expect(document.activeElement).toBe(cell('b4'));
  await user.keyboard('{Enter}{ArrowUp}{ArrowLeft}{Enter}');
  expect(onMove).toHaveBeenCalledExactlyOnceWith('b4', 'a5');
  rerender(<Board {...props(START)} interactive={false} />); // waiting for the reply
  rerender(<Board {...props(AFTER, { from: 'a6', to: 'b7' })} />);
  expect(document.activeElement).toBe(cell('a5'));
  expect(cell('a5').getAttribute('tabindex')).toBe('0');
  expect(cell('b7').getAttribute('aria-label')).toBe('b7, black king, last move');
});
