import { use, useState } from 'react';
import type { InitResponse, PostData } from '../../shared/types';
import { StaticBoard } from '../board/StaticBoard';
import type { Opponent } from '../engine';
import { context } from '../platform';
import { Frame, Game } from './Game';

const post = context.postData as Partial<PostData> | undefined;

/** Shown while the puzzle loads (the post's own position, so the page is never blank), or when it fails. */
export function Waiting({ onRetry }: { onRetry?: () => void }) {
  return (
    <Frame
      n={post?.n ?? null}
      side={post?.side ?? null}
      par={post?.par ?? null}
      counter=""
      board={post?.fen ? <StaticBoard fen={post.fen} orientation={post.side ?? 'w'} /> : <div className="board" />}
      panel={
        onRetry ? (
          <div className="flex flex-col items-start gap-3" role="alert">
            <p className="text-[16px] font-medium">Couldn't load the puzzle.</p>
            <button
              type="button"
              className="min-h-11 rounded-sm bg-accent px-4 font-mono text-[14px] font-medium text-on-accent"
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        ) : null
      }
    />
  );
}

export function App({ first, load, opponent }: {
  first: Promise<InitResponse | null>;
  load: () => Promise<InitResponse | null>;
  opponent: Opponent;
}) {
  const [initP, setInitP] = useState(first);
  const init = use(initP);
  if (!init) return <Waiting onRetry={() => setInitP(load())} />;
  return <Game init={init} opponent={opponent} />;
}
