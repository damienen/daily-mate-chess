import { createDevvitTest } from '@devvit/test/server/vitest';
import { redis } from '@devvit/web/server';
import { expect } from 'vitest';
import { getPlayer, getResults, getStreak, recordTry, recordWin } from './store';

const test = createDevvitTest();
const win = (o: { n?: number; today?: number; userId: string; moves: number; nowMs?: number }) =>
  recordWin({ n: 5, today: 5, username: o.userId, nowMs: 1000, ...o });

test('tries increment and stop once solved', async () => {
  expect(await recordTry(5, 'a')).toBe(1);
  expect(await recordTry(5, 'a')).toBe(2);
  await win({ userId: 'a', moves: 3 });
  expect(await recordTry(5, 'a')).toBe(2);
  expect(await getPlayer(5, 'a')).toEqual({ tries: 2, solved: true, moves: 3 });
});

test('recordWin twice counts once', async () => {
  await recordTry(5, 'a');
  const [x, y] = await Promise.all([win({ userId: 'a', moves: 3 }), win({ userId: 'a', moves: 3 })]);
  expect(y).toEqual(x);
  const again = await win({ userId: 'a', moves: 9 });
  expect(again).toEqual(x);
  const r = await getResults(5, 'a');
  expect(r.solved).toBe(1);
  expect(r.top).toHaveLength(1);
  expect(r.top[0]).toMatchObject({ moves: 3, tries: 1 });
});

test('leaderboard order: tries, then moves', async () => {
  await recordTry(5, 'six');
  await win({ userId: 'six', moves: 6 });
  await recordTry(5, 'four');
  await win({ userId: 'four', moves: 4 });
  await recordTry(5, 'slow');
  await recordTry(5, 'slow');
  await win({ userId: 'slow', moves: 3 });
  const r = await getResults(5, 'slow');
  expect(r.top.map((t) => t.username)).toEqual(['four', 'six', 'slow']);
  expect(r.top.map((t) => t.rank)).toEqual([1, 2, 3]);
  expect(r.me).toMatchObject({ rank: 3, tries: 2, moves: 3 });
  expect((await getResults(5, 'nobody')).me).toBeNull();
});

test('streak grows on consecutive on-day wins, not on archive wins', async () => {
  await recordTry(4, 'a');
  await win({ n: 4, today: 4, userId: 'a', moves: 3 });
  await recordTry(5, 'a');
  expect((await win({ n: 5, today: 5, userId: 'a', moves: 3 })).streak).toEqual({ current: 2, best: 2 });
  await recordTry(1, 'a');
  expect((await win({ n: 1, today: 5, userId: 'a', moves: 3 })).streak).toEqual({ current: 2, best: 2 });
  await recordTry(1, 'b');
  await win({ n: 1, today: 5, userId: 'b', moves: 3 });
  expect(await getStreak('b', 5)).toEqual({ current: 0, best: 0 });
});

test('firstTryPct and medianTries', async () => {
  expect(await getResults(5, null)).toMatchObject({ players: 0, firstTryPct: null, medianTries: null });
  const set: [string, number][] = [['a', 1], ['b', 1], ['c', 3], ['d', 7]];
  for (const [u, t] of set) {
    for (let i = 0; i < t; i++) await recordTry(5, u);
    await win({ userId: u, moves: 3 });
  }
  await recordTry(5, 'e'); // played, never solved
  const r = await getResults(5, null);
  expect(r).toMatchObject({ players: 5, solved: 4, firstTryPct: 40, medianTries: 1 });
});

test('claim taken but leaderboard row missing is repaired by a retry', async () => {
  await recordTry(5, 'a');
  await win({ userId: 'a', moves: 3 });
  await redis.zRem('lb:5', ['a']); // simulate a crash that lost the row
  expect((await getResults(5, 'a')).top).toHaveLength(0);
  await win({ userId: 'a', moves: 3 });
  const r = await getResults(5, 'a');
  expect(r.top).toHaveLength(1);
  expect(r.solved).toBe(1); // stats still counted once
});

test('a try racing a win never shows more tries than the leaderboard score used', async () => {
  await recordTry(5, 'a');
  await Promise.all([recordTry(5, 'a'), win({ userId: 'a', moves: 3 })]);
  const p = await getPlayer(5, 'a');
  expect((await getResults(5, 'a')).me?.tries).toBe(p.tries);
});
