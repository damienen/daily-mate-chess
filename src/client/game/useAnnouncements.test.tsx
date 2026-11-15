// @vitest-environment jsdom
import '../test/dom';
import { act, renderHook } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameState } from './core';
import { useAnnouncements } from './useAnnouncements';

const announce = vi.hoisted(() => vi.fn());
vi.mock('@ui-sdk/core', async (original) => ({ ...(await original<object>()), announce }));

const base: GameState = {
  fen: '',
  moves: [],
  sans: [],
  tries: 1,
  started: false,
  phase: 'playing',
  fail: null,
  error: null,
  lastMove: null,
  check: null,
  promotion: null,
  win: null,
  practice: false,
};
const results = { players: 1, solved: 1, firstTryPct: 0, dist: [0, 0, 1, 0, 0, 0], top: [], me: null };

beforeEach(() => {
  announce.mockClear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

function play(...states: Partial<GameState>[]) {
  const view = renderHook((s: GameState) => useAnnouncements(s), { initialProps: base });
  let state = base;
  for (const s of states) {
    state = { ...state, ...s };
    view.rerender(state);
  }
  return view;
}

test('nothing on mount, even for a game already over', () => {
  renderHook(() => useAnnouncements({ ...base, phase: 'won', sans: ['Qa5+', 'Kb7'] }));
  expect(announce).not.toHaveBeenCalled();
});

test("the opponent's reply, once, in words", () => {
  const view = play({ sans: ['Qa5+'], phase: 'thinking' }, { sans: ['Qa5+', 'Kb7'], phase: 'playing' });
  view.rerender({ ...base, sans: ['Qa5+', 'Kb7'], phase: 'playing', check: null });
  expect(announce).toHaveBeenCalledExactlyOnceWith('Opponent played king to b7');
});

test('a slow reply says the opponent is thinking, a quick one does not', async () => {
  play({ sans: ['Qa5+'], phase: 'thinking' });
  await act(() => vi.advanceTimersByTime(999));
  expect(announce).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTime(1));
  expect(announce).toHaveBeenCalledExactlyOnceWith('Opponent is thinking');

  announce.mockClear();
  play({ sans: ['Qa5+'], phase: 'thinking' }, { sans: ['Qa5+', 'Kb7'], phase: 'playing' });
  await act(() => vi.advanceTimersByTime(2000));
  expect(announce).toHaveBeenCalledExactlyOnceWith('Opponent played king to b7');
});

test('StrictMode (effects run twice on mount) still announces each event once', () => {
  const view = renderHook((s: GameState) => useAnnouncements(s), { initialProps: base, wrapper: StrictMode });
  view.rerender({ ...base, sans: ['Qa5+'], phase: 'thinking' });
  view.rerender({ ...base, sans: ['Qa5+', 'Kb7'], phase: 'playing' });
  view.rerender({ ...base, sans: ['Qa5+', 'Kb7', 'Qd8#'], phase: 'submitting' });
  view.rerender({ ...base, sans: ['Qa5+', 'Kb7', 'Qd8#'], phase: 'won', win: { tries: 1, moves: 2, streak: { current: 1, best: 1 }, results } });
  expect(announce.mock.calls).toEqual([['Opponent played king to b7'], ['Checkmate. Solved in 1 try.']]);
});

test('a lost try reads the banner text once', () => {
  const view = play({ sans: ['Qd7'], phase: 'thinking' }, { sans: ['Qd7', 'Rxf1#'], phase: 'failed', fail: 'mated' });
  view.rerender({ ...base, sans: ['Qd7', 'Rxf1#'], phase: 'failed', fail: 'mated', tries: 1 });
  expect(announce.mock.calls).toEqual([['Opponent played rook takes f1, checkmate'], ['You were checkmated.']]);
});

test('a verified win, once', () => {
  const win = { tries: 3, moves: 3, streak: { current: 1, best: 1 }, results };
  const view = play({ sans: ['Qd8#'], phase: 'submitting' }, { phase: 'won', win });
  view.rerender({ ...base, sans: ['Qd8#'], phase: 'won', win });
  expect(announce).toHaveBeenCalledExactlyOnceWith('Checkmate. Solved in 3 tries.');
});

test('a practice win does not claim the old result', () => {
  const win = { tries: 3, moves: 3, streak: { current: 1, best: 1 }, results };
  play({ practice: true, win }, { sans: ['Qd8#'], phase: 'won' }); // practice skips "submitting" in one update
  expect(announce).toHaveBeenCalledExactlyOnceWith('Checkmate.');
});
