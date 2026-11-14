import { Button } from '@ui-sdk/react/button';
import { use, useState } from 'react';
import type { InitResponse } from '../../shared/types';
import { StaticBoard } from '../board/StaticBoard';
import type { Opponent } from '../engine';
import { context } from '../platform';
import { readPost } from '../post';
import { Frame, Game } from './Game';

const post = readPost(context.postData);

/** Shown while the puzzle loads (the post's own position, so the page is never blank), or when it fails. */
export function Waiting({ onRetry }: { onRetry?: () => Promise<unknown> }) {
  return (
    <Frame
      n={post?.n ?? null}
      side={post?.side ?? null}
      par={post?.par ?? null}
      counter=""
      board={post ? <StaticBoard fen={post.fen} orientation={post.side} /> : <div className="board" />}
      panel={
        onRetry ? (
          <div className="flex flex-col items-start gap-3" role="alert">
            <p className="text-[17px] font-semibold">Couldn't load the puzzle.</p>
            <Button
              className="min-h-11 rounded-sm bg-accent px-4 font-mono text-[14px] font-medium text-on-accent"
              pendingAnnouncement="Loading the puzzle"
              onClick={onRetry}
            >
              Retry
            </Button>
          </div>
        ) : null
      }
    />
  );
}

export function App({ first, load, opponent }: {
  first: Promise<InitResponse | null>;
  load: () => Promise<InitResponse | null>;
  opponent: () => Opponent;
}) {
  const [initP, setInitP] = useState(first);
  const init = use(initP);
  // The Retry button stays pending (and focused) until the new load settles; only a success replaces the page.
  if (!init)
    return (
      <Waiting
        onRetry={() => {
          const next = load();
          return next.then((r) => r && setInitP(next));
        }}
      />
    );
  return <Game init={init} opponent={opponent} />;
}
