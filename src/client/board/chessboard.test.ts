// @vitest-environment jsdom
import '../test/dom';
import { checkServer, mount } from '@ui-sdk/core/testing';
import { afterEach, expect, test, vi } from 'vitest';
import type { Side } from '../../shared/types';
import { legalTargets } from '../game/core';
import { chessboard, type ChessboardOptions } from './chessboard';
import { squareAt } from './squares';

const WHITE = '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27'; // puzzle 001wR
const BLACK = '1k1r3r/1pp1Qp2/p1b5/4P3/3P1p2/2P2P2/PP1N4/4RRK1 b - - 0 25'; // puzzle 6FR1K

const markup = (orientation: Side) => {
  let rows = '';
  for (let row = 0; row < 8; row++) {
    let cells = '';
    for (let col = 0; col < 8; col++) cells += `<cell value="${squareAt(row * 8 + col, orientation)}" row="${row}" col="${col}"></cell>`;
    rows += `<row>${cells}</row>`;
  }
  return `<root aria-label="Chess board">${rows}</root>`;
};

function board(fen: string, orientation: Side, extra: Partial<ChessboardOptions> = {}) {
  const options = {
    fen,
    orientation,
    interactive: true,
    legalTargets: (from: string) => legalTargets(fen, from),
    onMove: vi.fn(),
    onIllegalTap: vi.fn(),
    lastMove: null,
    checkSquare: null,
    ...extra,
  };
  const view = mount(chessboard, options, markup(orientation));
  mounted.push(view);
  const cell = (square: string) => view.part('cell', square)!;
  const focused = () => (document.activeElement as HTMLElement).getAttribute('aria-label')!.split(',')[0];
  return { view, options, cell, focused };
}
const mounted: { unmount: () => void }[] = [];
afterEach(() => mounted.splice(0).forEach((m) => m.unmount()));

test('a grid of eight rows and 64 named cells with one tab stop, on the first piece that can move', () => {
  const { view, cell } = board(WHITE, 'w');
  expect(view.root.getAttribute('role')).toBe('grid');
  expect(view.root.querySelectorAll('[role="row"]')).toHaveLength(8);
  expect(view.root.querySelectorAll('[role="gridcell"]')).toHaveLength(64);
  const stops = view.root.querySelectorAll('[tabindex="0"]');
  expect(stops).toHaveLength(1);
  expect(stops[0]).toBe(cell('b4'));
  expect(cell('b4').getAttribute('aria-label')).toBe('b4, white queen');
  expect(cell('a8').getAttribute('aria-label')).toBe('a8, empty');
  expect(cell('b4').getAttribute('aria-selected')).toBe('false');
  expect(cell('b4').hasAttribute('aria-disabled')).toBe(false);
});

test('Tab enters the board once, on its tab stop', async () => {
  const { view, focused } = board(WHITE, 'w');
  await view.keys('Tab');
  expect(focused()).toBe('b4');
  await view.keys('Tab');
  expect(view.root.contains(document.activeElement)).toBe(false);
});

test('arrows move in the direction they point with white at the bottom', async () => {
  const { view, focused } = board(WHITE, 'w');
  await view.keys('Tab', 'ArrowUp');
  expect(focused()).toBe('b5');
  await view.keys('ArrowRight');
  expect(focused()).toBe('c5');
  await view.keys('ArrowDown', 'ArrowDown');
  expect(focused()).toBe('c3');
  await view.keys('ArrowLeft');
  expect(focused()).toBe('b3');
  await view.keys('Home');
  expect(focused()).toBe('a3');
  await view.keys('End');
  expect(focused()).toBe('h3');
  expect(view.root.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
});

test('arrows move in the direction they point with black at the bottom (the board is flipped)', async () => {
  const { view, focused, cell } = board(BLACK, 'b');
  expect(view.root.querySelector('[tabindex="0"]')).toBe(cell('c6')); // first black piece that can move, reading the flipped board
  await view.keys('Tab', 'ArrowDown');
  expect(focused()).toBe('c7'); // down the screen is up the ranks for black
  await view.keys('ArrowUp', 'ArrowUp');
  expect(focused()).toBe('c5');
  await view.keys('ArrowRight');
  expect(focused()).toBe('b5'); // right on screen is toward the a-file
  await view.keys('ArrowLeft');
  expect(focused()).toBe('c5');
  await view.keys('End');
  expect(focused()).toBe('a5');
  await view.keys('Home');
  expect(focused()).toBe('h5');
});

test('Enter selects a piece and Enter on a target moves it, once', async () => {
  const { view, options, cell, focused } = board(WHITE, 'w');
  await view.keys('Tab', 'Enter');
  expect(cell('b4').getAttribute('aria-selected')).toBe('true');
  expect(cell('a5').getAttribute('aria-label')).toBe('a5, empty, can move here');
  expect(cell('b5').getAttribute('aria-label')).toBe('b5, black pawn, can capture');
  await view.keys('ArrowUp', 'ArrowLeft');
  expect(focused()).toBe('a5');
  await view.keys('Enter');
  expect(options.onMove).toHaveBeenCalledExactlyOnceWith('b4', 'a5');
  expect(options.onIllegalTap).not.toHaveBeenCalled();
  expect(cell('b4').getAttribute('aria-selected')).toBe('false');
});

test('Space works like Enter, and Enter again on the selected piece puts it down', async () => {
  const { view, cell } = board(WHITE, 'w');
  await view.keys('Tab', 'Space');
  expect(cell('b4').getAttribute('aria-selected')).toBe('true');
  await view.keys('Enter');
  expect(cell('b4').getAttribute('aria-selected')).toBe('false');
});

test('activating a square the selected piece cannot reach reports it', async () => {
  const { view, options, cell } = board(WHITE, 'w');
  await view.keys('Tab', 'Enter', 'End', 'Enter'); // h4: the knight on c4 is in the way
  expect(options.onIllegalTap).toHaveBeenCalledExactlyOnceWith('h4');
  expect(options.onMove).not.toHaveBeenCalled();
  expect(cell('b4').getAttribute('aria-selected')).toBe('false');
});

test('another of your pieces takes the selection instead', async () => {
  const { view, options, cell } = board(WHITE, 'w');
  await view.keys('Tab', 'Enter', 'ArrowRight', 'Enter');
  expect(cell('c4').getAttribute('aria-selected')).toBe('true');
  expect(cell('b4').getAttribute('aria-selected')).toBe('false');
  expect(options.onIllegalTap).not.toHaveBeenCalled();
});

test('a board that is not interactive can be read and moved through, not activated', async () => {
  const { view, options, cell, focused } = board(WHITE, 'w', { interactive: false });
  expect(view.root.querySelectorAll('[tabindex="0"]')).toHaveLength(1);
  expect(cell('b4').getAttribute('aria-disabled')).toBe('true');
  expect(cell('b4').hasAttribute('aria-selected')).toBe(false);
  await view.keys('Tab', 'Enter', 'ArrowUp', 'ArrowLeft', 'Enter');
  expect(focused()).toBe('a5');
  await view.click(cell('b4'));
  await view.click(cell('a5'));
  expect(cell('b4').hasAttribute('data-selected')).toBe(false);
  expect(options.onMove).not.toHaveBeenCalled();
  expect(options.onIllegalTap).not.toHaveBeenCalled();
});

test('clicks: tap a piece, then a target', async () => {
  const { view, options, cell } = board(WHITE, 'w');
  await view.click(cell('c4'));
  expect(cell('c4').getAttribute('aria-selected')).toBe('true');
  expect(cell('c4').getAttribute('tabindex')).toBe('0'); // the tab stop follows a press
  expect(cell('b4').getAttribute('tabindex')).toBe('-1');
  await view.click(cell('d6'));
  expect(options.onMove).toHaveBeenCalledExactlyOnceWith('c4', 'd6');
});

test('a click with no pointer (a screen reader) also moves the tab stop', () => {
  const { cell } = board(WHITE, 'w');
  cell('c4').click();
  expect(cell('c4').getAttribute('aria-selected')).toBe('true');
  expect(cell('c4').getAttribute('tabindex')).toBe('0');
});

test('state marks for styling: last move, check, targets', () => {
  const { cell } = board(WHITE, 'w', { lastMove: { from: 'b7', to: 'a6' }, checkSquare: 'e2' });
  expect(cell('a6').getAttribute('aria-label')).toBe('a6, black king, last move');
  expect(cell('a6').hasAttribute('data-last')).toBe(true);
  expect(cell('e2').getAttribute('aria-label')).toBe('e2, white king, in check');
  expect(cell('e2').hasAttribute('data-check')).toBe(true);
});

test('renders on the server with the same tab stop', () => {
  const html = checkServer(
    chessboard,
    { fen: WHITE, orientation: 'w', interactive: true, legalTargets: (f: string) => legalTargets(WHITE, f), onMove: () => {}, lastMove: null, checkSquare: null },
    markup('w'),
  );
  expect(html.match(/tabindex="0"/g)).toHaveLength(1);
});
