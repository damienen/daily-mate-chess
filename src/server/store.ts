import { redis } from '@devvit/web/server';
import { nextStreak, puzzleDate, score, shownStreak, unscore, type StreakRecord } from '../shared/daily';
import type { LeaderRow, PlayerState, ResultsResponse, Streak } from '../shared/types';
import { resultsId } from './puzzles';

const uKey = (n: number, userId: string) => `u:${resultsId(n)}:${userId}`;
const lbKey = (n: number) => `lb:${resultsId(n)}`;
const statsKey = (n: number) => `stats:${resultsId(n)}`;
const streakKey = (userId: string) => `streak:${userId}`;
const BUCKETS = ['t1', 't2', 't3', 't4', 't5', 't6plus'] as const;

export async function getPlayer(n: number, userId: string): Promise<PlayerState> {
  const h = await redis.hGetAll(uKey(n, userId));
  // `moves` is the claim field (see recordWin), so it alone defines "solved".
  return {
    tries: Number(h.tries ?? 0),
    solved: h.moves !== undefined,
    moves: h.moves ? Number(h.moves) : null,
    commented: h.commented !== undefined,
  };
}

export async function recordTry(n: number, userId: string): Promise<number> {
  const key = uKey(n, userId);
  // Watched transaction: a win claimed between the check and the increment aborts it, so the
  // displayed tries can never exceed the tries used for the leaderboard score.
  for (let attempt = 0; attempt < 3; attempt++) {
    const txn = await redis.watch(key);
    const p = await getPlayer(n, userId);
    if (p.solved) {
      await txn.unwatch();
      return p.tries;
    }
    await txn.multi();
    await txn.hIncrBy(key, 'tries', 1);
    const res = await txn.exec();
    if (res && res.length > 0) {
      const tries = Number(res[0]);
      if (tries === 1) await redis.hIncrBy(statsKey(n), 'players', 1);
      return tries;
    }
  }
  return (await getPlayer(n, userId)).tries;
}

async function getStreakRecord(userId: string): Promise<StreakRecord | null> {
  const h = await redis.hGetAll(streakKey(userId));
  if (h.last === undefined) return null;
  return { current: Number(h.current), best: Number(h.best), last: Number(h.last) };
}

export async function getStreak(userId: string, today: number): Promise<Streak> {
  return shownStreak(await getStreakRecord(userId), today);
}

export async function recordWin(a: {
  n: number;
  today: number;
  userId: string;
  username: string;
  moves: number;
  tries?: number; // the game's own count: kept when higher, for a try whose request never arrived
  line?: string[]; // both sides' moves in SAN, kept for the player's comment
  nowMs: number;
}): Promise<{ tries: number; streak: Streak }> {
  const key = uKey(a.n, a.userId);
  // Atomic claim on `moves`: only the request that creates it records stats.
  const won = (await redis.hSetNX(key, 'moves', String(a.moves))) === 1;
  if (won) {
    const counted = Number((await redis.hGet(key, 'tries')) ?? 0);
    await redis.hSet(key, {
      at: String(a.nowMs),
      tries: String(Math.max(counted, a.tries ?? 0, 1)),
      ...(a.line?.length ? { line: a.line.join(' ') } : {}),
    });
  }
  const h = await redis.hGetAll(key);
  const tries = Number(h.tries ?? 1) || 1;
  const moves = Number(h.moves);
  const at = Number(h.at ?? a.nowMs);
  // Idempotent (same member, same score), so a retry repairs a row lost to a crash after the claim.
  await redis.zAdd(lbKey(a.n), { member: a.username, score: score(tries, moves, Math.max(0, Math.floor((at - puzzleDate(a.n).getTime()) / 1000))) });
  if (won) {
    // ponytail: a crash between the claim and these increments loses this player's stats counts
    // (exactly-once is kept; they are not repairable without a second claim field).
    await redis.hIncrBy(statsKey(a.n), 'solved', 1);
    await redis.hIncrBy(statsKey(a.n), tries >= 6 ? 't6plus' : `t${tries}`, 1);
  }
  if (a.n === a.today) {
    // Idempotent (nextStreak keeps a record already at n), so safe for both racing requests.
    const rec = nextStreak(await getStreakRecord(a.userId), a.n, a.today);
    await redis.hSet(streakKey(a.userId), { current: String(rec.current), best: String(rec.best), last: String(rec.last) });
  }
  return { tries, streak: await getStreak(a.userId, a.today) };
}

export async function getResults(n: number, username: string | null): Promise<ResultsResponse> {
  const h = await redis.hGetAll(statsKey(n));
  const players = Number(h.players ?? 0);
  const solved = Number(h.solved ?? 0);
  const rows = await redis.zRange(lbKey(n), 0, 9, { by: 'rank' });
  const top: LeaderRow[] = rows.map((r, i) => ({ rank: i + 1, username: r.member, ...unscore(r.score) }));
  let me: LeaderRow | null = null;
  if (username) {
    const rank = await redis.zRank(lbKey(n), username);
    const s = await redis.zScore(lbKey(n), username);
    if (rank !== undefined && s !== undefined) me = { rank: rank + 1, username, ...unscore(s) };
  }
  return {
    players,
    solved,
    firstTryPct: players > 0 ? Math.round((100 * Number(h.t1 ?? 0)) / players) : null,
    dist: BUCKETS.map((b) => Number(h[b] ?? 0)),
    top,
    me,
  };
}

/** The stored winning line (SAN), or null for a win recorded before lines were kept. */
export async function getLine(n: number, userId: string): Promise<string[] | null> {
  const line = await redis.hGet(uKey(n, userId), 'line');
  return line ? line.split(' ') : null;
}

/** True for the one request that may post this player's result comment. */
export const claimComment = async (n: number, userId: string) => (await redis.hSetNX(uKey(n, userId), 'commented', '1')) === 1;
export const unclaimComment = (n: number, userId: string) => redis.hDel(uKey(n, userId), ['commented']);

const SUBSCRIBED = 'subscribed';
export const isSubscribed = async (userId: string) => (await redis.hGet(SUBSCRIBED, userId)) !== undefined;
export const markSubscribed = (userId: string) => redis.hSet(SUBSCRIBED, { [userId]: '1' });

/** Approves something the app posted, so it skips the mod queue (new subreddits filter a lot). The app
 *  installs as a moderator; if approving fails, the post or comment still exists, so only log it. */
export async function approveQuietly(thing: { approve(): Promise<void> }, what: string): Promise<void> {
  try {
    await thing.approve();
  } catch (e) {
    console.error(`could not approve ${what}`, e);
  }
}

/** The stickied comment under puzzle `n`'s post; result comments are replies to it. */
const stickyKey = (n: number) => `sticky:${resultsId(n)}`;
export const setStickyId = (n: number, id: string) => redis.set(stickyKey(n), id);
export const stickyIdFor = async (n: number) => (await redis.get(stickyKey(n))) ?? null;

/** The post that carries puzzle `n`, if it has been created. */
export async function postIdFor(n: number): Promise<string | null> {
  const id = await redis.get(`post:${n}`);
  return id?.startsWith('t3_') ? id : null;
}
