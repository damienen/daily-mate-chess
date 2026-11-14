import { redis } from '@devvit/web/server';
import { OPPONENT_DEPTH } from '../shared/constants';
import type { Engine } from './engine';
import type { Reply } from './verify';

// Spec's `replies` hash, keyed by depth so changing OPPONENT_DEPTH never serves stale moves.
const KEY = `replies:d${OPPONENT_DEPTH}`;

export function cachedReply(engine: Engine): Reply {
  return async (fen, deadlineMs) => {
    const hit = await redis.hGet(KEY, fen);
    if (hit) return hit;
    const move = await engine.bestMove(fen, deadlineMs);
    await redis.hSet(KEY, { [fen]: move });
    return move;
  };
}
