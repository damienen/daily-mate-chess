import type { InitResponse, ResultsResponse, Streak } from '../../shared/types';

type Props = {
  init: InitResponse;
  win: { tries: number; moves: number; streak: Streak; results: ResultsResponse } | null;
  onPlayAgain: () => void;
};

// Placeholder until the result card task replaces this body.
export function ResultCard({ init, win, onPlayAgain }: Props) {
  const tries = win?.tries ?? init.player.tries;
  const moves = win?.moves ?? init.player.moves;
  return (
    <section className="flex flex-col gap-2 border-t border-ink pt-3" aria-label="Result">
      <p className="text-lg font-semibold">
        Solved{moves !== null ? ` · mate in ${moves} moves` : ''} · {tries} {tries === 1 ? 'try' : 'tries'}
      </p>
      <button type="button" className="self-start font-mono text-sm text-ink-2 underline underline-offset-4" onClick={onPlayAgain}>
        Play again for fun
      </button>
    </section>
  );
}
