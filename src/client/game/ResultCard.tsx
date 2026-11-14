import './result.css';
import { useEffect, useRef, useState } from 'react';
import { msUntilNext } from '../../shared/daily';
import type { InitResponse, LeaderRow, ResultsResponse, Streak } from '../../shared/types';
import { api } from '../api';
import { exitExpandedMode } from '../platform';
import { clock, community, count, triesMoves } from './format';

type Props = {
  init: InitResponse;
  win: { tries: number; moves: number; streak: Streak; results: ResultsResponse } | null;
  onPlayAgain: () => void;
};

/** "Next puzzle in hh:mm:ss", ticking once a second until the turn of the day. */
function Countdown() {
  const [end] = useState(() => Date.now() + msUntilNext(Date.now()));
  const [left, setLeft] = useState(() => end - Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      const ms = end - Date.now();
      setLeft(ms);
      if (ms <= 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [end]);
  if (left <= 0) return <p className="font-mono text-[14px]">A new puzzle is up.</p>;
  return (
    <p className="font-mono text-[14px] text-ink-2">
      Next puzzle in <span className="text-ink tabular-nums">{clock(left)}</span>
    </p>
  );
}

function Row({ row, mine, label }: { row: LeaderRow; mine: boolean; label?: string }) {
  return (
    <li className={mine ? 'lb-row lb-mine' : 'lb-row'} aria-current={mine ? 'true' : undefined}>
      {label ? (
        <span className="lb-you">{label}</span>
      ) : (
        <>
          <span className="lb-rank">{row.rank}.</span>
          <span className="truncate">u/{row.username}</span>
        </>
      )}
      <span className="lb-score">{triesMoves(row.tries, row.moves)}</span>
    </li>
  );
}

function Leaderboard({ results, archive }: { results: ResultsResponse; archive: boolean }) {
  const me = results.me;
  const meInTop = me !== null && me.rank <= results.top.length;
  const box = useRef<HTMLDivElement>(null);
  // On a short phone the list scrolls; bring the player's own row into view. Only this box scrolls, never the page.
  useEffect(() => {
    const el = box.current;
    const mine = el?.querySelector<HTMLElement>('.lb-mine');
    if (el && mine) el.scrollTop = Math.max(0, mine.offsetTop + mine.offsetHeight - el.clientHeight);
  }, [results]);
  if (!results.top.length) return <p className="text-[15px] text-ink-2">Nobody has solved it yet.</p>;
  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-y-auto min-[900px]:flex-none">
      <h3 id="lb-title" className="lb-title">
        {archive ? 'Top 10' : 'Top 10 today'}
      </h3>
      <ol className="lb" aria-labelledby="lb-title">
        {results.top.map((r) => (
          <Row key={r.rank} row={r} mine={meInTop && r.username === me.username} />
        ))}
        {me && !meInTop && (
          <>
            <li className="lb-gap" aria-hidden="true">
              ⋯
            </li>
            <Row row={me} mine label={`you: #${me.rank.toLocaleString('en-US')}`} />
          </>
        )}
      </ol>
    </div>
  );
}

export function ResultCard({ init, win, onPlayAgain }: Props) {
  // A logged-out win carries no server results, and a reload of a solved puzzle carries none at all.
  const given = win && win.results.players > 0 ? win.results : null;
  const [fetched, setFetched] = useState<ResultsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (given) return;
    let live = true;
    api.results().then(
      (r) => live && setFetched(r),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [given, attempt]);

  useEffect(() => heading.current?.focus(), []);

  const results = given ?? fetched;
  const tries = win?.tries ?? init.player.tries;
  const moves = win?.moves ?? init.player.moves;
  const streak = win?.streak ?? init.streak;
  const archive = init.n < init.today;
  const stats = results && community(results);

  return (
    <section className="result flex min-h-0 flex-1 flex-col gap-3" aria-labelledby="result-title">
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="result-title" ref={heading} tabIndex={-1} className="text-[21px] leading-tight font-semibold outline-none min-[900px]:text-[26px]">
            {moves !== null ? `Mate in ${count(moves, 'move', 'moves')}` : 'Solved'} · {count(tries, 'try', 'tries')}
          </h2>
          <span className="shrink-0 font-mono text-[14px] text-accent-text">Par {init.par}</span>
        </div>
        {!init.loggedIn ? (
          <p className="text-[15px] leading-snug text-ink-2">Log in to save your streak and join the leaderboard.</p>
        ) : (
          streak.current > 0 && (
            <p className="text-[16px] leading-snug">
              🔥 {streak.current}-day streak
              {streak.best > streak.current && <span className="text-ink-2"> (best {streak.best})</span>}
            </p>
          )
        )}
        {stats && (
          <p className="text-[15px] leading-snug text-ink-2">
            {archive ? 'All players' : 'Today'}: {stats}
          </p>
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col border-t border-ink pt-2 min-[900px]:flex-none">
        {results ? (
          <Leaderboard results={results} archive={archive} />
        ) : failed ? (
          <p className="text-[15px] text-ink-2" role="alert">
            Couldn't load the leaderboard.{' '}
            <button
              type="button"
              className="underline underline-offset-4"
              onClick={() => {
                setFailed(false);
                setAttempt((a) => a + 1);
              }}
            >
              Retry
            </button>
          </p>
        ) : (
          <p className="animate-pulse font-mono text-[14px] text-ink-2">Loading the leaderboard…</p>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-ink pt-2">
        {archive ? (
          <p className="text-[15px] leading-snug text-ink-2">This is an archive puzzle — streaks count on the day.</p>
        ) : (
          <Countdown />
        )}
        <div className="flex flex-wrap items-center gap-x-4">
          <button
            type="button"
            className="min-h-11 rounded-sm bg-accent px-4 font-mono text-[15px] font-medium text-on-accent active:opacity-85"
            onClick={(e) => exitExpandedMode(e.nativeEvent)}
          >
            Discuss the line
          </button>
          <button type="button" className="min-h-11 font-mono text-[13px] text-ink-2 underline underline-offset-4" onClick={onPlayAgain}>
            Play again for fun
          </button>
        </div>
      </div>
    </section>
  );
}
