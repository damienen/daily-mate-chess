import { createDevvitTest } from '@devvit/test/server/vitest';
import { reddit, redis } from '@devvit/web/server';
import { expect, vi } from 'vitest';
import { EPOCH_MS } from '../shared/constants';
import { ensureDailyPost } from './daily';
import { puzzleFor } from './puzzles';

const test = createDevvitTest();

function mockReddit() {
  let i = 0;
  const distinguish = vi.fn(async () => {});
  const approve = vi.fn(async () => {});
  const submitCustomPost = vi
    .spyOn(reddit, 'submitCustomPost')
    .mockImplementation((async () => ({ id: `t3_p${++i}`, approve })) as never);
  const submitComment = vi.spyOn(reddit, 'submitComment').mockImplementation((async () => ({ id: 't1_s', distinguish, approve })) as never);
  return { submitCustomPost, submitComment, distinguish, approve };
}

test('concurrent calls create one post; next day creates another', async () => {
  const m = mockReddit();
  const t = EPOCH_MS + 3600_000;
  const [a, b] = await Promise.all([ensureDailyPost(t), ensureDailyPost(t)]);
  expect([a.created, b.created].sort()).toEqual([false, true]);
  expect(a.postId).toBe(b.postId);
  expect(m.submitCustomPost).toHaveBeenCalledTimes(1);
  expect(m.distinguish).toHaveBeenCalledWith(true);
  expect(m.approve).toHaveBeenCalledTimes(2); // the post and its sticky comment
  const next = await ensureDailyPost(t + 86400_000);
  expect(next).toMatchObject({ n: 1, created: true });
  expect(next.postId).not.toBe(a.postId);
});

test('postData matches the puzzle', async () => {
  const m = mockReddit();
  await ensureDailyPost(EPOCH_MS + 2 * 86400_000);
  const p = puzzleFor(2);
  expect(m.submitCustomPost.mock.calls[0]![0]).toMatchObject({
    postData: { n: 2, fen: p.fen, side: p.side, par: p.par },
  });
});

test('failed post creation releases the claim; failed comment keeps the post', async () => {
  const m = mockReddit();
  m.submitCustomPost.mockRejectedValueOnce(new Error('boom'));
  await expect(ensureDailyPost(EPOCH_MS)).rejects.toThrow('boom');
  m.submitComment.mockRejectedValueOnce(new Error('nope'));
  const r = await ensureDailyPost(EPOCH_MS);
  expect(r.created).toBe(true);
  expect((await ensureDailyPost(EPOCH_MS)).created).toBe(false);
});

test('failed id store after a successful post: later runs create no second post', async () => {
  const m = mockReddit();
  const realSet = redis.set.bind(redis);
  vi.spyOn(redis, 'set').mockImplementation(async (k, v, o) => {
    if (v.startsWith('t3_')) throw new Error('redis down');
    return realSet(k, v, o);
  });
  const a = await ensureDailyPost(EPOCH_MS);
  expect(a).toMatchObject({ postId: 't3_p1', created: true });
  vi.restoreAllMocks();
  mockReddit();
  expect(await ensureDailyPost(EPOCH_MS)).toEqual({ n: 0, postId: '', created: false });
  expect(m.submitCustomPost).toHaveBeenCalledTimes(1);
});

test('a deleted or removed post is replaced once, even by concurrent runs', async () => {
  const m = mockReddit();
  const first = await ensureDailyPost(EPOCH_MS);
  const getPost = vi
    .spyOn(reddit, 'getPostById')
    .mockImplementation((async (id: string) => ({ id, removed: id === first.postId, removedByCategory: undefined })) as never);
  const [a, b] = await Promise.all([ensureDailyPost(EPOCH_MS), ensureDailyPost(EPOCH_MS)]);
  expect([a.created, b.created].sort()).toEqual([false, true]);
  expect(a.postId).toBe(b.postId);
  expect(a.postId).not.toBe(first.postId);
  expect(m.submitCustomPost).toHaveBeenCalledTimes(2);
  expect(await ensureDailyPost(EPOCH_MS)).toMatchObject({ postId: a.postId, created: false });
  expect(getPost).toHaveBeenCalled();
});

test('a post deleted by its author counts as gone; a failed check does not', async () => {
  const m = mockReddit();
  const first = await ensureDailyPost(EPOCH_MS);
  vi.spyOn(reddit, 'getPostById').mockRejectedValueOnce(new Error('api down'));
  expect(await ensureDailyPost(EPOCH_MS)).toMatchObject({ postId: first.postId, created: false });
  vi.spyOn(reddit, 'getPostById').mockImplementation((async (id: string) => ({ id, removed: false, removedByCategory: 'deleted' })) as never);
  expect(await ensureDailyPost(EPOCH_MS)).toMatchObject({ created: true });
  expect(m.submitCustomPost).toHaveBeenCalledTimes(2);
});

test('a failed approve keeps the post and its sticky comment', async () => {
  const m = mockReddit();
  m.approve.mockRejectedValue(new Error('not a mod'));
  const r = await ensureDailyPost(EPOCH_MS);
  expect(r.created).toBe(true);
  expect(m.distinguish).toHaveBeenCalledWith(true);
});

test('a post from before a day\'s puzzle was swapped is deleted and replaced', async () => {
  const m = mockReddit();
  const t = EPOCH_MS + 27 * 86400_000;
  const old = await ensureDailyPost(t);
  const del = vi.fn(async () => {});
  vi.spyOn(reddit, 'getPostById').mockImplementation((async (id: string) =>
    id === old.postId
      ? { id, removed: false, removedByCategory: undefined, title: 'Daily Mate #1: Black to move, mate in 6', delete: del }
      : { id, removed: false, removedByCategory: undefined, title: m.submitCustomPost.mock.calls.at(-1)![0].title, delete: del }) as never);
  const r = await ensureDailyPost(t);
  expect(r).toMatchObject({ n: 27, created: true });
  expect(del).toHaveBeenCalledTimes(1);
  expect(m.submitCustomPost.mock.calls.at(-1)![0].title).toBe('Daily Mate #1 (Easy): White to move, mate in 3');
  expect(await ensureDailyPost(t)).toMatchObject({ postId: r.postId, created: false });
});
