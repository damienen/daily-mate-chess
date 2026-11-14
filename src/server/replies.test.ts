import { createDevvitTest } from '@devvit/test/server/vitest';
import { expect, vi } from 'vitest';
import { cachedReply } from './replies';

const test = createDevvitTest();

test('second call for the same FEN hits the cache', async () => {
  const bestMove = vi.fn(async () => 'e2e4');
  const reply = cachedReply(bestMove);
  expect(await reply('fen-a')).toBe('e2e4');
  expect(await reply('fen-a')).toBe('e2e4');
  expect(bestMove).toHaveBeenCalledTimes(1);
  await reply('fen-b');
  expect(bestMove).toHaveBeenCalledTimes(2);
});
