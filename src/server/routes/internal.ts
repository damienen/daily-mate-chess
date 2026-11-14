import { Hono } from 'hono';
import type { UiResponse } from '@devvit/web/shared';
import { ensureDailyPost } from '../daily';

export const internal = new Hono();

internal.post('/scheduler/daily-post', async (c) => {
  await ensureDailyPost(Date.now());
  return c.json({ status: 'ok' });
});

internal.post('/triggers/on-app-install', async (c) => {
  await ensureDailyPost(Date.now());
  return c.json({ status: 'ok' });
});

internal.post('/menu/post-today', async (c) => {
  try {
    const { n, postId, created } = await ensureDailyPost(Date.now());
    if (created) {
      return c.json<UiResponse>({
        showToast: `Posted puzzle #${n + 1}.`,
        navigateTo: `https://www.reddit.com/comments/${postId.replace(/^t3_/, '')}`,
      });
    }
    return c.json<UiResponse>({ showToast: `Puzzle #${n + 1} is already posted.` });
  } catch (e) {
    console.error('post-today failed', e);
    return c.json<UiResponse>({ showToast: 'Could not create the post. Try again.' });
  }
});
