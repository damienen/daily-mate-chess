import { Button } from '@ui-sdk/react/button';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { sideName } from '../../shared/daily';
import type { InitResponse, Side } from '../../shared/types';
import { Board } from '../board/Board';
import { PromotionPicker } from '../board/PromotionPicker';
import type { Opponent } from '../engine';
import { track } from '../platform';
import { ResultCard, type Social } from './ResultCard';
import type { GameState } from './core';
import { fx, sound, useFeedback } from './feedback';
import { primary, secondary } from './format';
import { FAIL_TEXT, useAnnouncements } from './useAnnouncements';
import { useGame } from './useGame';

const tabStop = (box: HTMLElement | null) => box?.querySelector<HTMLElement>('[role="gridcell"][tabindex="0"]');

/** Page frame shared by the game and its loading state: header on top, board, then the panel. */
export function Frame({ n, side, par, counter, board, panel }: {
  n: number | null;
  side: Side | null;
  par: number | null;
  counter: ReactNode;
  board: ReactNode;
  panel: ReactNode;
}) {
  return (
    <main className="mx-auto flex h-dvh max-w-[1040px] flex-col gap-3 overflow-hidden px-3 pt-3 pb-3 min-[900px]:px-8 min-[900px]:pt-6">
      <header className="border-b-2 border-ink pb-2">
        <div className="flex items-baseline justify-between gap-3">
          <h1 className="text-[13px] font-semibold tracking-[0.18em] uppercase">Daily Chess</h1>
          {n !== null && <span className="font-mono text-[13px] text-ink-2">#{n + 1}</span>}
        </div>
        <div className="mt-0.5 flex items-baseline justify-between gap-3">
          <p className="min-h-[1.25em] text-[18px] leading-tight font-semibold min-[900px]:text-[23px]">
            {side && par !== null && (
              <>
                {sideName(side)} to move · <span className="text-accent-text">Mate in {par}</span>
              </>
            )}
          </p>
          <p className="text-[18px] leading-tight font-semibold tabular-nums whitespace-nowrap min-[900px]:text-[23px]">{counter}</p>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-4 min-[900px]:flex-row min-[900px]:items-start min-[900px]:gap-8">
        {/* Squares stay >= 40px on a 360px phone; the height cap leaves room for the panel below. */}
        <div className="relative mx-auto w-[min(100%,calc(100dvh-236px))] [anchor-name:--board] shrink-0 p-1 min-[900px]:mx-0 min-[900px]:w-[min(560px,calc(100dvh-140px))]">
          {board}
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 min-[900px]:pt-1">{panel}</div>
      </div>
    </main>
  );
}

function MoveList({ state, startFen, side }: { state: GameState; startFen: string; side: Side }) {
  if (!state.sans.length && state.phase === 'playing')
    return <p className="text-[15px] text-ink-2">Tap or drag a piece to move it. Checkmate wins.</p>;
  const first = Number(startFen.split(' ')[5]) || 1;
  // One group per move number ("27. Qa5+ Kb7"), kept on one line; groups wrap.
  const groups: { label: string; sans: string[] }[] = [];
  state.sans.forEach((san, i) => {
    const ply = i + (side === 'b' ? 1 : 0);
    const num = first + Math.floor(ply / 2);
    if (ply % 2 === 0 || i === 0) groups.push({ label: ply % 2 ? `${num}…` : `${num}.`, sans: [] });
    groups[groups.length - 1]!.sans.push(san);
  });
  return (
    // column-reverse keeps the newest moves in view when the list outgrows its box
    <div className="flex h-full flex-col-reverse overflow-y-auto">
      <p className="mb-auto font-mono text-[15px] leading-relaxed min-[900px]:text-[17px]" aria-label="Moves">
        {groups.map((g) => (
          <span key={g.label} className="mr-3 inline-block whitespace-nowrap">
            <span className="mr-1 text-ink-2">{g.label}</span>
            {g.sans.join(' ')}{' '}
          </span>
        ))}
        {state.phase === 'thinking' && (
          <span className="animate-pulse text-ink-2" aria-hidden="true">
            …
          </span>
        )}
      </p>
    </div>
  );
}

export function Game({ init, opponent }: { init: InitResponse; opponent: () => Opponent }) {
  const { state, game, targets } = useGame(init, opponent);
  const [shake, setShake] = useState(0);
  const [social, setSocial] = useState<Social>({ commented: init.player.commented, joined: init.subscribed });
  useAnnouncements(state);
  useFeedback(state);
  const muted = useSyncExternalStore(sound.subscribe, sound.muted);

  const boardBox = useRef<HTMLDivElement>(null);
  const solvedOnLoad = init.player.solved;

  // The board is interactive now, unless the puzzle was already solved (then it shows the result card).
  useEffect(() => {
    if (!solvedOnLoad) track.ready();
  }, [solvedOnLoad]);

  // After "Play again for fun" the card is gone: put focus on the board's tab stop.
  useEffect(() => {
    if (state.practice) tabStop(boardBox.current)?.focus();
  }, [state.practice]);

  const won = state.phase === 'won';
  const moveNo = state.moves.length + (state.phase === 'playing' ? 1 : 0);
  const counter = won ? '' : `${state.practice ? 'Practice' : `Try ${state.started ? state.tries : state.tries + 1}`} · Move ${Math.max(1, moveNo)}`;
  // The king that was mated tips over: the opponent's on a win, the player's own when they were mated.
  const mate = state.check !== null && (won || state.phase === 'submitting' || state.fail === 'mated');

  const board = (
    // On a phone the won board shrinks to a small diagram so the result card fits below it with no scrolling
    // (top 5 rows under 800 px tall, top 10 from 800 px; see ResultCard).
    <div
      ref={boardBox}
      className={`${mate ? 'is-mate' : ''} ${won ? 'mx-auto max-[899px]:w-[max(120px,calc(100dvh-560px))] max-[899px]:[@media(min-height:800px)]:w-[calc(100dvh-690px)]' : ''}`}
    >
      <Board
        fen={state.fen}
        orientation={init.side}
        interactive={state.phase === 'playing' && !state.promotion}
        legalTargets={targets}
        onMove={game.move}
        lastMove={state.lastMove}
        checkSquare={state.check}
        shake={shake}
        onIllegalTap={() => {
          fx.illegal();
          setShake((s) => s + 1);
        }}
      />
      <PromotionPicker
        side={init.side}
        open={state.promotion !== null}
        onPick={game.promote}
        onCancel={() => game.promote(null)}
        returnFocus={() => tabStop(boardBox.current)}
      />
    </div>
  );

  let panel: ReactNode;
  if (won) {
    panel = <ResultCard init={init} win={state.win} social={social} onSocial={(s) => setSocial((was) => ({ ...was, ...s }))} onPlayAgain={game.playAgain} />;
  } else {
    let notice: ReactNode = null;
    if (state.phase === 'failed' && state.fail)
      notice = (
        <div className="fade-in flex flex-col items-start gap-3 border-2 border-ink bg-paper-2 p-3">
          <p className="text-[17px] leading-snug">{FAIL_TEXT[state.fail]}</p>
          <Button className={primary} onClick={game.restart}>
            Try again
          </Button>
        </div>
      );
    else if (state.phase === 'error')
      notice = (
        <div className="fade-in flex flex-col items-start gap-3 border-2 border-ink p-3" role="alert">
          <p className="text-[17px] leading-snug">{state.error}</p>
          <Button className={primary} onClick={game.retry}>
            Retry
          </Button>
        </div>
      );
    else if (state.phase === 'submitting')
      notice = (
        <p className="animate-pulse font-mono text-[14px] text-ink-2" role="status">
          Checking your mate…
        </p>
      );
    panel = (
      <>
        <div className="min-h-[64px] flex-1 overflow-y-auto min-[900px]:max-h-[260px] min-[900px]:flex-none">
          {notice ?? <MoveList state={state} startFen={init.fen} side={init.side} />}
        </div>
        {state.phase !== 'failed' && (
          <div className="flex items-center gap-3">
            <Button className={secondary} onClick={game.restart} disabled={!state.started || state.phase === 'submitting'}>
              Restart
            </Button>
            {state.phase === 'error' && <span className="text-[13px] text-ink-2">Restart ends this try.</span>}
            <Button className="ml-auto min-h-11 font-mono text-[13px] text-ink-2 underline underline-offset-4" aria-pressed={!muted} onClick={sound.toggle}>
              Sound {muted ? 'off' : 'on'}
            </Button>
          </div>
        )}
      </>
    );
  }

  return <Frame n={init.n} side={init.side} par={init.par} counter={counter} board={board} panel={panel} />;
}
