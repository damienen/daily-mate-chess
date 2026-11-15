// Inline feed view. Must paint in well under a second: no chess.js, no engine, and the board comes from the
// post's own data with no request. Init and results load afterwards to fill in the numbers.
import './splash.css';
import { useCallback, useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { sideName } from '../../shared/daily';
import type { InitResponse, ResultsResponse } from '../../shared/types';
import { api } from '../api';
import { StaticBoard } from '../board/StaticBoard';
import { count, puzzleLabel, splashStats } from '../game/format';
import { context, goToPost, openGame } from '../platform';
import { readPost } from '../post';

// Checked, so a malformed post falls back to /api/init instead of breaking the board.
const post = readPost(context.postData);

const play = (e: MouseEvent) => openGame(e.nativeEvent);

export function Splash() {
  const [init, setInit] = useState<InitResponse | null>(null);
  const [results, setResults] = useState<ResultsResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const seq = useRef(0); // a response from an older load is ignored
  const loadedAt = useRef(0);
  const load = useCallback(() => {
    const id = ++seq.current;
    loadedAt.current = Date.now();
    // Current data stays on screen until the new data lands, so a refresh never flashes the board.
    api.init().then(
      (r) => id === seq.current && (setInit(r), setFailed(false)),
      () => id === seq.current && setFailed(true),
    );
    api.results().then((r) => id === seq.current && setResults(r), () => {});
  }, []);
  useEffect(load, [load]);

  // The expanded game is a separate document and this one stays alive underneath: refresh on return.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible' && Date.now() - loadedAt.current >= 1000) load();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  const puzzle = post ?? init;
  const solved = init?.player.solved ?? false;
  const archive = init !== null && init.n < init.today;
  const streak = init?.loggedIn ? init.streak.current : 0;
  const me = solved ? results?.me : null;
  const todayId = init?.todayPostId;

  let footer: ReactNode = null;
  if (failed)
    footer = (
      <span>
        {puzzle ? "Couldn't load your score." : "Couldn't load the puzzle."}{' '}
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
  else if (results) {
    // Under 400 px the header's date already says which day, and the first-try share makes way for the streak.
    const [played, pct] = splashStats(results);
    footer = (
      <span className="truncate">
        {archive && <span className="max-[399px]:hidden">Archive: </span>}
        {played}
        {pct && <span className={streak > 0 || todayId || (init && !init.loggedIn) ? 'max-[399px]:hidden' : undefined}> · {pct}</span>}
      </span>
    );
  }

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
                    ? `${sideName(puzzle.side)} to move`
                    : null}
              </p>
              <p className={solved ? undefined : 'text-accent-text'}>
                {me && results ? `#${me.rank.toLocaleString('en-US')} of ${results.solved.toLocaleString('en-US')}` : puzzle && `Mate in ${puzzle.par}`}
              </p>
              <p className="splash-blurb">Find the forced checkmate. Everyone gets the same position, and the fewest tries wins.</p>
            </div>
            <button type="button" className="splash-play" onClick={play}>
              {solved ? 'View result' : 'Play'}
            </button>
          </div>
        </div>
      </div>

      <footer className="flex min-h-5 items-baseline justify-between gap-3 font-mono text-[13px] text-ink-2">
        {footer}
        {todayId ? (
          <button type="button" className="shrink-0 py-1 whitespace-nowrap text-ink underline underline-offset-3" onClick={() => goToPost(todayId)}>
            Today's puzzle
          </button>
        ) : streak > 0 ? (
          <span className="shrink-0 whitespace-nowrap text-ink">{streak}-day streak</span>
        ) : (
          init && !init.loggedIn && <span className="shrink-0 whitespace-nowrap">Log in to save your score</span>
        )}
      </footer>
    </main>
  );
}
