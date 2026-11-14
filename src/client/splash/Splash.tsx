// Inline feed view. Must paint in well under a second: no chess.js, no engine, and the board comes from the
// post's own data with no request. Init and results load afterwards to fill in the numbers.
import './splash.css';
import { useCallback, useEffect, useState, type MouseEvent, type ReactNode } from 'react';
import type { InitResponse, PostData, ResultsResponse } from '../../shared/types';
import { api } from '../api';
import { StaticBoard } from '../board/StaticBoard';
import { count, puzzleLabel, splashStats } from '../game/format';
import { context, requestExpandedMode } from '../platform';

function postData(d: unknown): PostData | null {
  const p = d as Partial<PostData> | null | undefined;
  return p &&
    Number.isInteger(p.n) && p.n! >= 0 &&
    typeof p.fen === 'string' && p.fen.split(' ')[0]!.split('/').length === 8 &&
    (p.side === 'w' || p.side === 'b') &&
    typeof p.par === 'number'
    ? (p as PostData)
    : null;
}

const post = postData(context.postData);

// Must run synchronously inside the click: Reddit only opens expanded mode from a user gesture.
const play = (e: MouseEvent) => requestExpandedMode(e.nativeEvent, 'game');

export function Splash() {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [results, setResults] = useState<ResultsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    api.init().then(setInit, () => setFailed(true));
    api.results().then(setResults, () => {});
  }, []);
  useEffect(load, [load]);

  const puzzle = post ?? init;
  const solved = init?.player.solved ?? false;
  const archive = init !== null && init.n < init.today;
  const streak = init?.loggedIn ? init.streak.current : 0;

  let footer: ReactNode = null;
  if (failed && !post)
    footer = (
      <span>
        Couldn't load the puzzle.{' '}
        <button
          type="button"
          className="underline underline-offset-3"
          onClick={() => {
            setFailed(false);
            load();
          }}
        >
          Retry
        </button>
      </span>
    );
  else if (results)
    footer = (
      <span className="truncate">
        {/* The header's date already says which day; the word only fits from 400 px up. */}
        {archive && <span className="max-[399px]:hidden">Archive · </span>}
        {splashStats(results)}
      </span>
    );

  return (
    <main className="splash">
      <header className="flex items-baseline justify-between gap-3 border-b-2 border-ink pb-1.5">
        <h1 className="text-[13px] font-semibold tracking-[0.18em] whitespace-nowrap uppercase">Daily Chess</h1>
        {puzzle && <span className="truncate font-mono text-[13px] text-ink-2">{puzzleLabel(puzzle.n)}</span>}
      </header>

      <div className="splash-body">
        <div className="splash-stage">
          {/* The board is a second, larger target for the same action; the Play button is the accessible one. */}
          <div className="splash-board" onClick={play} aria-hidden="true">
            {puzzle ? <StaticBoard fen={puzzle.fen} orientation={puzzle.side} /> : <div className="board" />}
          </div>
          <div className="splash-info">
            <div className="splash-lines">
              <p className={solved ? 'text-accent-text' : undefined}>
                {solved
                  ? `Solved · ${count(init!.player.tries, 'try', 'tries')}`
                  : puzzle
                    ? `${puzzle.side === 'w' ? 'White' : 'Black'} to move`
                    : ' '}
              </p>
              <p className={solved ? undefined : 'text-accent-text'}>{puzzle ? `Par: mate in ${puzzle.par}` : ' '}</p>
              <p className="splash-blurb">Find the forced checkmate. Everyone gets the same position; fewest tries wins.</p>
            </div>
            <button type="button" className="splash-play" onClick={play}>
              {solved ? 'View result' : 'Play'}
            </button>
          </div>
        </div>
      </div>

      <footer className="flex min-h-5 items-baseline justify-between gap-3 font-mono text-[13px] text-ink-2">
        {footer}
        {streak > 0 && (
          <span className="shrink-0 whitespace-nowrap text-ink" aria-label={`${streak}-day streak`}>
            🔥 {streak}
            <span className="max-[399px]:hidden">-day streak</span>
          </span>
        )}
      </footer>
    </main>
  );
}
