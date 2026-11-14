import { redis } from '@devvit/web/server';
import type { Engine } from './engine';
import type { Reply } from './verify';

const KEY = 'replies';

export function cachedReply(engine: Engine): Reply {
  return async (fen) => {
    const hit = await redis.hGet(KEY, fen);
    if (hit) return hit;
    const move = await engine.bestMove(fen);
    await redis.hSet(KEY, { [fen]: move });
    return move;
  };
}
