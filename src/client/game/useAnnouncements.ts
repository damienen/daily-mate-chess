import { announce } from '@ui-sdk/core';
import { useEffect, useRef } from 'react';
import type { FailKind, GameState } from './core';
import { count, sanWords } from './format';

export const FAIL_TEXT: Record<FailKind, string> = {
  mated: 'You were checkmated.',
  stalemate: "Stalemate. That's a draw.",
  repetition: 'Draw by repetition.',
  fifty: 'Draw by the fifty-move rule.',
  material: "Draw. There isn't enough material left to mate.",
  rejected: "We couldn't confirm that mate. Start a new try.",
  unconfirmed:
    "We couldn't confirm that win. Your device's opponent played a different move from ours, so the opponent will now reply from our server. Try again.",
};

// What a screen reader can't see on the board: the opponent's reply, a lost try, the win, a slow reply.
export function useAnnouncements(state: GameState) {
  const seen = useRef({ plies: state.sans.length, phase: state.phase });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { plies: state.sans.length, phase: state.phase };
    const plies = state.sans.length;
    if (plies > prev.plies && plies % 2 === 0) announce(`Opponent played ${sanWords(state.sans[plies - 1]!)}`);
    if (state.phase === prev.phase) return;
    if (state.phase === 'failed' && state.fail) announce(FAIL_TEXT[state.fail]);
    if (state.phase === 'won' && prev.phase === 'submitting')
      announce(state.win && !state.practice ? `Checkmate. Solved in ${count(state.win.tries, 'try', 'tries')}.` : 'Checkmate.');
  }, [state]);
  useEffect(() => {
    if (state.phase !== 'thinking') return;
    const id = setTimeout(() => announce('Opponent is thinking'), 1000);
    return () => clearTimeout(id);
  }, [state.phase]);
}
