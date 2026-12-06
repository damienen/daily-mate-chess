import { reddit, redis } from '@devvit/web/server';
import { postTitle, puzzleNumber } from '../shared/daily';
import { isOverridden, puzzleFor } from './puzzles';
import { approveQuietly, setStickyId } from './store';

const COMMENT =
  "Talking through the line? Please put moves in spoiler tags, like `>!Qh7+!<`, so nobody gets it by accident. How many tries did it take you? Results posted from the game land under this comment.";
const UNKNOWN = 'created-unknown';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** True when the day's post was deleted or removed, so the day needs a new one. Also true for a day whose
 *  puzzle was swapped after its post went up (the title no longer matches): that post shows the old
 *  position, so the app deletes it as its author. A failed check says no: a duplicate post is worse than
 *  waiting for the next hourly run. */
async function postIsGone(n: number, postId: string): Promise<boolean> {
  try {
    const post = await reddit.getPostById(postId as `t3_${string}`);
    console.log(`daily post check #${n}: ${postId} removed=${post.removed} category=${post.removedByCategory} title="${post.title}"`);
    if (post.removed || post.removedByCategory !== undefined) return true;
    if (isOverridden(n) && post.title !== postTitle(n, puzzleFor(n))) {
      await post.delete().catch((e: unknown) => console.error(`could not delete outdated post ${postId}`, e));
      return true;
    }
    return false;
  } catch (e) {
    console.error(`could not check post ${postId}`, e);
    return false;
  }
}

export async function ensureDailyPost(nowMs: number): Promise<{ n: number; postId: string; created: boolean }> {
  const n = puzzleNumber(nowMs);
  const key = `post:${n}`;
  // The pending claim expires so a crash mid-creation cannot block the day forever.
  const claimed = await redis.set(key, 'pending', { nx: true, expiration: new Date(Date.now() + 60_000) });
  console.log(`ensureDailyPost n=${n} claimed=${claimed} stored=${claimed ? '' : await redis.get(key)}`);
  if (!claimed) {
    for (let i = 0; i < 25; i++) {
      const v = await redis.get(key);
      if (v === UNKNOWN) return { n, postId: '', created: false };
      if (v?.startsWith('t3_') && (await postIsGone(n, v))) {
        // One run wins the right to replace this post; the others wait for the new one.
        if (await redis.set(`replaced:${v}`, '1', { nx: true, expiration: new Date(Date.now() + 2 * 86400_000) })) {
          await redis.del(key);
          return ensureDailyPost(nowMs);
        }
        await sleep(200);
        continue;
      }
      if (v && v !== 'pending') return { n, postId: v, created: false };
      if (!v) return ensureDailyPost(nowMs); // claim expired; take it
      await sleep(200);
    }
    throw new Error(`post for #${n} is still being created`);
  }
  const p = puzzleFor(n);
  let post;
  try {
    post = await reddit.submitCustomPost({
      title: postTitle(n, p),
      entry: 'default',
      postData: { n, fen: p.fen, side: p.side, par: p.par },
      textFallback: { text: `${postTitle(n, p)}. Play it in the Reddit app or on new Reddit.` },
    });
  } catch (e) {
    await redis.del(key);
    throw e;
  }
  try {
    await redis.set(key, post.id);
  } catch {
    try {
      await redis.set(key, post.id);
    } catch (e) {
      // The post exists but its id was not stored. Pin the day with a marker (no expiry) so later
      // runs do not create a duplicate; a human has to look at this.
      console.error(`ALERT: post for #${n} created as ${post.id} but the id could not be stored`, e);
      await redis.set(key, UNKNOWN).catch(() => {});
      return { n, postId: post.id, created: true };
    }
  }
  await approveQuietly(post, `post ${post.id}`);
  try {
    const sticky = await reddit.submitComment({ id: post.id, text: COMMENT, runAs: 'APP' });
    await approveQuietly(sticky, `sticky comment ${sticky.id}`);
    await sticky.distinguish(true);
    await setStickyId(n, sticky.id);
  } catch (e) {
    console.error('sticky comment failed', e);
  }
  return { n, postId: post.id, created: true };
}
