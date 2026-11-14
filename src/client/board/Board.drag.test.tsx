// @vitest-environment jsdom
import '../test/dom';
import { act, render, screen } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { legalTargets } from '../game/core';
import { Board } from './Board';

const START = '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27';
const AFTER = '6nr/pk3p1p/2p5/Qp6/2N5/2P1P3/4KPqP/8 w - - 2 28'; // 27. Qa5+ Kb7
const CAPTURED = '6nr/p4p1p/2p5/kp6/2N5/2P1P3/4KPqP/8 w - - 0 28'; // the king took the queen on a5
const SIZE = 50; // px per square; the board sits at 0,0 with white at the bottom

// jsdom has no layout, pointer capture or frames: lay squares out from their names, and run frames on a timer.
beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const sq = this.getAttribute('data-square');
    if (!sq) return DOMRect.fromRect({ x: 0, y: 0, width: 8 * SIZE, height: 8 * SIZE });
    return DOMRect.fromRect({ x: 'abcdefgh'.indexOf(sq[0]!) * SIZE, y: (8 - Number(sq[1])) * SIZE, width: SIZE, height: SIZE });
  });
  for (const key of ['clientWidth', 'clientHeight'] as const)
    vi.spyOn(HTMLElement.prototype, key, 'get').mockReturnValue(8 * SIZE);
  Element.prototype.setPointerCapture = () => {};
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.hasPointerCapture = () => false;
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 0) as unknown as number;
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
});

function setup({ fen = START, interactive = true } = {}) {
  const onMove = vi.fn();
  const onIllegalTap = vi.fn();
  const props = (f: string, live = interactive, lastMove: { from: string; to: string } | null = null) => ({
    fen: f,
    orientation: 'w' as const,
    interactive: live,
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

const cell = (sq: string) => document.querySelector<HTMLElement>(`[data-square="${sq}"]`)!;
const centre = (sq: string): [number, number] => ['abcdefgh'.indexOf(sq[0]!) * SIZE + SIZE / 2, (8 - Number(sq[1])) * SIZE + SIZE / 2];
const frame = () => act(() => new Promise((r) => setTimeout(r, 5)));
const pointer = (type: string, target: Element, [x, y]: [number, number]) =>
  act(() => {
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: type === 'pointerup' ? 0 : 1 }),
    );
  });
const pointerClick = (target: Element) =>
  act(() => {
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
  });

async function drag(from: string, to: [number, number], { release = true } = {}) {
  await pointer('pointerdown', cell(from), centre(from));
  const [x, y] = centre(from);
  await pointer('pointermove', cell(from), [x + 10, y + 10]);
  await frame();
  await pointer('pointermove', cell(from), to);
  await frame();
  if (release) {
    await pointer('pointerup', cell(from), to);
    await frame();
  }
}
const selected = () => document.querySelector('[aria-selected="true"]')?.getAttribute('data-square') ?? null;
const dragging = () => document.querySelectorAll('[data-dragging]').length;

test('a legal drop moves once, and the click that follows does nothing', async () => {
  const { onMove, onIllegalTap } = setup();
  await drag('b4', centre('a5'));
  expect(onMove).toHaveBeenCalledExactlyOnceWith('b4', 'a5');
  await pointerClick(cell('b4'));
  expect(onMove).toHaveBeenCalledTimes(1);
  expect(onIllegalTap).not.toHaveBeenCalled();
  expect(dragging()).toBe(0);
});

test('an illegal drop reports once and the piece goes back to its square', async () => {
  const { onMove, onIllegalTap } = setup();
  await drag('b4', centre('h4')); // the knight on c4 is in the way
  expect(onIllegalTap).toHaveBeenCalledExactlyOnceWith('h4');
  expect(onMove).not.toHaveBeenCalled();
  expect(cell('b4').querySelector('.piece')).not.toBeNull();
  expect(cell('b4').style.getPropertyValue('--drag-x')).toBe('');
  expect(dragging()).toBe(0);
  expect(selected()).toBe('b4');
});

test('a press with no movement on the selected piece puts it down, and its click does nothing more', async () => {
  const { onMove, onIllegalTap } = setup();
  await act(() => cell('b4').click());
  expect(selected()).toBe('b4');
  await pointer('pointerdown', cell('b4'), centre('b4'));
  await pointer('pointerup', cell('b4'), centre('b4'));
  await frame();
  expect(selected()).toBeNull();
  await pointerClick(cell('b4'));
  expect(selected()).toBeNull();
  expect(onMove).not.toHaveBeenCalled();
  expect(onIllegalTap).not.toHaveBeenCalled();
});

test('a release outside the board cancels silently', async () => {
  const { onMove, onIllegalTap } = setup();
  await drag('b4', [900, 900]);
  expect(onMove).not.toHaveBeenCalled();
  expect(onIllegalTap).not.toHaveBeenCalled();
  expect(dragging()).toBe(0);
  expect(selected()).toBe('b4');
});

test('Escape during a drag cancels it silently', async () => {
  const { onMove, onIllegalTap } = setup();
  await drag('b4', centre('a5'), { release: false });
  expect(dragging()).toBe(2); // the board and the origin square
  await act(() => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  expect(dragging()).toBe(0);
  await pointer('pointerup', cell('b4'), centre('a5'));
  await frame();
  expect(onMove).not.toHaveBeenCalled();
  expect(onIllegalTap).not.toHaveBeenCalled();
});

test('a new position during a drag drops it: no move, no report, no selection left', async () => {
  const { onMove, onIllegalTap, rerender, props } = setup();
  await drag('b4', centre('b5'), { release: false }); // b5 is a capture now, and a black pawn after the reply too
  expect(dragging()).toBe(2);
  rerender(<Board {...props(AFTER)} />);
  await frame();
  expect(dragging()).toBe(0);
  expect(cell('b4').style.getPropertyValue('--drag-x')).toBe('');
  await pointer('pointerup', cell('b4'), centre('b5'));
  await frame();
  expect(onMove).not.toHaveBeenCalled();
  expect(onIllegalTap).not.toHaveBeenCalled();
  expect(selected()).toBeNull();
  expect(dragging()).toBe(0);
  expect(cell('b4').style.getPropertyValue('--drag-x')).toBe('');
});

test('a press while the board is not interactive leaves no selection behind', async () => {
  const { rerender, props } = setup({ interactive: false });
  await pointer('pointerdown', cell('b4'), centre('b4'));
  await pointer('pointerup', cell('b4'), centre('b4'));
  await pointerClick(cell('b4'));
  await act(() => cell('b4').click());
  rerender(<Board {...props(START, true)} />);
  expect(selected()).toBeNull();
  expect(dragging()).toBe(0);
});

test('a press makes that square the tab stop, and the arrows carry on from it', async () => {
  setup();
  await pointer('pointerdown', cell('d5'), centre('d5'));
  await pointer('pointerup', cell('d5'), centre('d5'));
  expect(cell('d5').getAttribute('tabindex')).toBe('0');
  expect(cell('b4').getAttribute('tabindex')).toBe('-1');
  cell('d5').focus();
  await act(() => {
    cell('d5').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }));
  });
  expect(document.activeElement).toBe(cell('d6'));
});

test('focus stays on its square when the reply captures the piece standing there', async () => {
  const { rerender, props } = setup({ fen: START });
  rerender(<Board {...props(AFTER)} />); // Qa5+ Kb7 played; put the tab stop and focus on the queen
  await pointer('pointerdown', cell('a5'), centre('a5'));
  await pointer('pointerup', cell('a5'), centre('a5'));
  cell('a5').focus();
  rerender(<Board {...props(CAPTURED, true, { from: 'b7', to: 'a5' })} />);
  expect(document.activeElement).toBe(cell('a5'));
  expect(cell('a5').getAttribute('tabindex')).toBe('0');
  expect(screen.getByRole('gridcell', { name: 'a5, black king, last move' })).toBe(cell('a5'));
});
