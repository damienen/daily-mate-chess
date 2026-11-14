// @vitest-environment jsdom
import '../test/dom';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef, useState } from 'react';
import { expect, test, vi } from 'vitest';
import { PromotionPicker } from './PromotionPicker';

const tick = () => act(() => new Promise((r) => setTimeout(r, 0)));

function Harness({ onPick, onCancel }: { onPick: (p: string) => void; onCancel: () => void }) {
  const [open, setOpen] = useState(false);
  const square = useRef<HTMLDivElement>(null);
  return (
    <>
      <div ref={square} role="gridcell" tabIndex={0} aria-label="f2, black pawn" />
      <button type="button" onClick={() => setOpen(true)}>
        promote
      </button>
      <PromotionPicker
        side="b"
        open={open}
        onPick={(p) => (onPick(p), setOpen(false))}
        onCancel={() => (onCancel(), setOpen(false))}
        returnFocus={() => square.current}
      />
    </>
  );
}

async function openPicker() {
  const onPick = vi.fn();
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(<Harness onPick={onPick} onCancel={onCancel} />);
  screen.getByRole('gridcell').focus();
  await act(() => screen.getByText('promote').click());
  await tick();
  return { user, onPick, onCancel };
}

test('opens as a named modal dialog with focus on the queen', async () => {
  await openPicker();
  const dialog = screen.getByRole('dialog', { name: 'Promote to' });
  expect(dialog.getAttribute('aria-modal')).toBe('true');
  for (const name of ['Queen', 'Rook', 'Bishop', 'Knight']) expect(screen.getByRole('button', { name })).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Queen' }));
});

test('Tab stays inside the dialog', async () => {
  const { user } = await openPicker();
  const dialog = screen.getByRole('dialog');
  for (let i = 0; i < 6; i++) {
    await user.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  }
  await user.tab({ shift: true });
  expect(dialog.contains(document.activeElement)).toBe(true);
});

test('Escape cancels and focus returns to the board', async () => {
  const { user, onPick, onCancel } = await openPicker();
  await user.keyboard('{Escape}');
  await tick();
  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(document.activeElement).toBe(screen.getByRole('gridcell'));
});

test('a press outside the dialog does not cancel', async () => {
  const { user, onCancel, onPick } = await openPicker();
  const wash = document.querySelector('[data-slot="dialog-backdrop"]')!;
  await user.pointer({ keys: '[MouseLeft]', target: wash });
  fireEvent.pointerDown(document.body);
  fireEvent.mouseDown(document.body);
  fireEvent.pointerUp(document.body);
  fireEvent.click(document.body);
  await tick();
  expect(onCancel).not.toHaveBeenCalled();
  expect(onPick).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog', { name: 'Promote to' })).toBeTruthy();
});

test('Cancel cancels', async () => {
  const { user, onCancel } = await openPicker();
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await tick();
  expect(onCancel).toHaveBeenCalledTimes(1);
});

test('a choice calls onPick once and focus returns to the board', async () => {
  const { user, onPick, onCancel } = await openPicker();
  await user.tab();
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Rook' }));
  await user.keyboard('{Enter}');
  await tick();
  expect(onPick).toHaveBeenCalledExactlyOnceWith('r');
  expect(onCancel).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(screen.getByRole('gridcell'));
});
