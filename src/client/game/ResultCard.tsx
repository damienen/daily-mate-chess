import './result.css';
import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { puzzleDate } from '../../shared/daily';
import type { InitResponse, LeaderRow, ResultsResponse } from '../../shared/types';
import { api } from '../api';
import { closeGame, goToPost, postId, subreddit } from '../platform';
import type { Win } from './core';
import { clock, count, primary, secondary } from './format';

/** What the player has already done from the card; kept by Game so it survives "Play again". */
export type Social = { commented: boolean; joined: boolean };
type Props = {
  init: InitResponse;
  win: Win | null;
  social: Social;
  onSocial: (s: Partial<Social>) => void;
  onPlayAgain: () => void;
};

const link = 'underline underline-offset-4';

/** "A new puzzle is up", with a way to it once the day's post exists (it is created a few minutes into the day). */
function NewPuzzle({ n }: { n: number }) {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    if (id) return;
    let live = true;
    const look = () =>
      api.init().then(
        (r) => live && r.today > n && r.todayPostId && setId(r.todayPostId),
        () => {},
      );
    void look();
    const timer = setInterval(look, 60_000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [n, id]);
  return (
    <p className="font-mono text-[14px]">
      {id ? (
        <>
          A new puzzle is up.{' '}
          <Button className={link} onClick={() => goToPost(id)}>
            Play it
          </Button>
        </>
      ) : (
        <span className="text-ink-2">The next puzzle is on its way…</span>
      )}
    </p>
  );
}

/** "Next puzzle in hh:mm:ss", ticking once a second until the turn of the day. */
function Countdown({ n }: { n: number }) {
  const end = puzzleDate(n + 1).getTime(); // the end of this puzzle's day, even for a win just after midnight
  const [left, setLeft] = useState(() => end - Date.now());
  useEffect(() => {
    const id = setInterval(() => {
      const ms = end - Date.now();
      setLeft(ms);
      if (ms <= 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [end]);
  if (left <= 0) return <NewPuzzle n={n} />;
  return (
    <p className="font-mono text-[14px] text-ink-2">
      Next puzzle in <span className="text-ink tabular-nums">{clock(left)}</span>
    </p>
  );
}

/** How many tries everyone needed, one bar per count; the player's own bar is the accent one. */
function Histogram({ results, tries }: { results: ResultsResponse; tries: number }) {
  const max = Math.max(1, ...results.dist);
  const mine = Math.min(tries, 6) - 1;
  return (
    <div>
      <h3 className="lb-title">
        Tries it took
        {results.firstTryPct !== null && <span className="hist-note"> · {results.firstTryPct}% first try</span>}
      </h3>
      <ol className="hist">
        {results.dist.map((players, i) => (
          <li
            key={i}
            className={i === mine ? 'hist-col hist-mine' : 'hist-col'}
            aria-label={`${i === 5 ? '6 or more tries' : count(i + 1, 'try', 'tries')}: ${count(players, 'player', 'players')}`}
          >
            <span className="hist-bar" style={{ height: players ? `max(2px, ${(100 * players) / max}%)` : 0, animationDelay: `${i * 40}ms` }} />
            <span className="hist-n" aria-hidden="true">
              {i === 5 ? '6+' : i + 1}
            </span>
          </li>
        ))}
      </ol>
    </div>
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
      <span className="lb-score">{count(row.tries, 'try', 'tries')}</span>
      <span className="lb-score">{count(row.moves, 'move', 'moves')}</span>
    </li>
  );
}

// Short screens get the top 5 so the card fits with no scrolling; the player's own row is always shown.
const SHORT = '(max-width: 899px) and (max-height: 799px), (max-height: 599px)';
const onResize = (cb: () => void) => {
  const m = window.matchMedia(SHORT);
  m.addEventListener('change', cb);
  return () => m.removeEventListener('change', cb);
};
const rowLimit = () => (window.matchMedia(SHORT).matches ? 5 : 10);

function Leaderboard({ results, archive }: { results: ResultsResponse; archive: boolean }) {
  const limit = useSyncExternalStore(onResize, rowLimit);
  const shown = results.top.slice(0, limit);
  const me = results.me;
  const meShown = me !== null && shown.some((r) => r.username === me.username);
  if (!shown.length) return <p className="text-[15px] text-ink-2">Nobody has solved it yet.</p>;
  return (
    <>
      <h3 id="lb-title" className="lb-title">
        {archive ? 'Leaderboard' : "Today's leaderboard"}
      </h3>
      <ol className="lb" aria-labelledby="lb-title">
        {shown.map((r) => (
          <Row key={`${r.rank}-${r.username}`} row={r} mine={r.username === me?.username} />
        ))}
        {me && !meShown && (
          <>
            <li className="lb-gap" aria-hidden="true">
              ⋯
            </li>
            <Row row={me} mine label={`you: #${me.rank.toLocaleString('en-US')}`} />
          </>
        )}
      </ol>
    </>
  );
}

type Sending = 'idle' | 'busy' | 'failed';

export function ResultCard({ init, win, social, onSocial, onPlayAgain }: Props) {
  // A logged-out win carries no server results, and a reload of a solved puzzle carries none at all.
  const given = win && win.results.players > 0 ? win.results : null;
  const [fetched, setFetched] = useState<ResultsResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  // Posting a comment and joining are the player's own separate choices; neither is needed to keep playing.
  const { commented, joined } = social;
  const [posting, setPosting] = useState<Sending>('idle');
  const [joining, setJoining] = useState<Sending>('idle');
  const send = (call: () => Promise<{ ok: boolean }>, state: (s: Sending) => void, done: () => void) => {
    state('busy');
    call().then(
      (r) => (r.ok ? (done(), state('idle')) : state('failed')),
      () => state('failed'),
    );
  };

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

  return (
    // A fresh win waits a beat so the mate is seen on the board first.
    <section className={`result flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto ${win ? 'result-fresh' : ''}`} aria-labelledby="result-title">
      <div className="flex flex-col gap-1">
        <h2 id="result-title" ref={heading} tabIndex={-1} className="text-[21px] leading-tight font-semibold outline-none min-[900px]:text-[26px]">
          {moves !== null ? `Mate in ${count(moves, 'move', 'moves')}` : 'Solved'} · {count(tries, 'try', 'tries')}
        </h2>
        {moves !== null && (
          <p className="text-[15px] leading-snug text-ink-2">
            {moves > init.par ? `The fastest mate takes ${count(init.par, 'move', 'moves')}.` : "That's the fastest mate there is."}
          </p>
        )}
        {!init.loggedIn ? (
          <p className="text-[15px] leading-snug text-ink-2">Log in to save your streak and join the leaderboard.</p>
        ) : (
          streak.current > 0 && (
            <p className="text-[16px] leading-snug">
              <span className="font-semibold">{streak.current}</span>-day streak
              {streak.best > streak.current && <span className="text-ink-2"> (best {streak.best})</span>}
            </p>
          )
        )}
      </div>

      {results && results.solved > 0 && <Histogram results={results} tries={tries} />}

      <div className="border-t border-ink pt-2">
        {results ? (
          <Leaderboard results={results} archive={archive} />
        ) : failed ? (
          <p className="text-[15px] text-ink-2" role="alert">
            Couldn't load the leaderboard.{' '}
            <Button
              className={link}
              onClick={() => {
                setFailed(false);
                setAttempt((a) => a + 1);
              }}
            >
              Retry
            </Button>
          </p>
        ) : (
          <p className="animate-pulse font-mono text-[14px] text-ink-2">Loading the leaderboard…</p>
        )}
      </div>

      <div className="flex flex-col gap-2 border-t border-ink pt-2">
        {archive ? (
          <p className="text-[15px] leading-snug text-ink-2">
            This is an archive puzzle. Streaks only count on the puzzle's own day.{' '}
            {init.todayPostId && (
              <Button className={`${link} text-ink`} onClick={() => goToPost(init.todayPostId!)}>
                Play today's puzzle
              </Button>
            )}
          </p>
        ) : (
          <Countdown n={init.n} />
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {init.loggedIn && !commented ? (
            <Button className={primary} disabled={posting === 'busy'} onClick={() => send(api.comment, setPosting, () => onSocial({ commented: true }))}>
              {posting === 'busy' ? 'Posting…' : 'Comment my result'}
            </Button>
          ) : (
            <Button className={primary} onClick={(e) => (postId ? goToPost(postId) : closeGame(e.nativeEvent))}>
              {commented ? 'See the comments' : 'Discuss the line'}
            </Button>
          )}
          {init.loggedIn && !joined && subreddit && (
            <Button className={secondary} disabled={joining === 'busy'} onClick={() => send(api.subscribe, setJoining, () => onSocial({ joined: true }))}>
              Join r/{subreddit}
            </Button>
          )}
          <Button className={`min-h-11 font-mono text-[13px] text-ink-2 ${link}`} onClick={onPlayAgain}>
            Play again
          </Button>
        </div>
        {(posting === 'failed' || joining === 'failed') && (
          <p className="text-[14px] text-ink-2" role="alert">
            {posting === 'failed' ? "Couldn't post your comment." : "Couldn't join."} Try again.
          </p>
        )}
      </div>
    </section>
  );
}
