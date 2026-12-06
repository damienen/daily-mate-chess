import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { MAX_WIN_MOVES, UCI_MOVE, VERIFY_BUDGET_MS } from '../../shared/constants';
import { lineText, puzzleNumber, shownNumber } from '../../shared/daily';
import type { ActionResponse, InitResponse, ReplyResponse, TryResponse, WinResponse } from '../../shared/types';
import { puzzleFor } from '../puzzles';
import { cachedReply } from '../replies';
import {
  approveQuietly,
  claimComment,
  getLine,
  getPlayer,
  getResults,
  getStreak,
  isSubscribed,
  markSubscribed,
  postIdFor,
  recordTry,
  recordWin,
  stickyIdFor,
  unclaimComment,
} from '../store';
import { BusyError, nextReply, verifyWin, withBudget } from '../verify';

/** The player's moves, and with a win the game's own try count (0 when absent or not a sane count). */
async function readMoves(req: Request): Promise<{ moves: string[]; tries: number } | null> {
  const body = (await req.json().catch(() => null)) as { moves?: unknown; tries?: unknown } | null;
  const moves = body?.moves;
  if (!Array.isArray(moves) || moves.length > MAX_WIN_MOVES) return null;
  if (!moves.every((m) => typeof m === 'string' && UCI_MOVE.test(m))) return null;
  const t = body?.tries;
  return { moves: moves as string[], tries: typeof t === 'number' && Number.isInteger(t) && t > 0 ? Math.min(t, 999) : 0 };
}

/** A Reddit API hiccup must not break the game: an unknown username is just null. */
const currentUsername = () => reddit.getCurrentUsername().then((u) => u ?? null, () => null);

/** One name for the leaderboard member and the `me` lookup: the username, else the user id. */
const memberName = async (userId: string) => (await currentUsername()) ?? userId;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const api = new Hono();

const puzzleN = (today = puzzleNumber(Date.now())) => {
  const n = (context.postData as { n?: unknown } | undefined)?.n;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : today;
};

api.get('/init', async (c) => {
  const today = puzzleNumber(Date.now());
  const n = puzzleN(today);
  const p = puzzleFor(n);
  const userId = context.userId;
  const res: InitResponse = {
    n,
    fen: p.fen,
    side: p.side,
    par: p.par,
    today,
    todayPostId: n < today ? await postIdFor(today) : null,
    loggedIn: userId !== undefined,
    subscribed: userId ? await isSubscribed(userId) : false,
    player: userId ? await getPlayer(n, userId) : { tries: 0, solved: false, moves: null, commented: false },
    streak: userId ? await getStreak(userId, today) : { current: 0, best: 0 },
  };
  return c.json(res);
});

api.post('/try', async (c) => {
  const userId = context.userId;
  const tries = userId ? await recordTry(puzzleN(), userId) : 0;
  return c.json<TryResponse>({ tries });
});

api.post('/win', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json<WinResponse>({ ok: false, reason: 'logged-out' });
  const body = await readMoves(c.req.raw);
  if (!body) return c.json<WinResponse>({ ok: false, reason: 'illegal' });
  const { moves } = body;
  const today = puzzleNumber(Date.now());
  const n = puzzleN(today);
  const player = await getPlayer(n, userId);
  if (player.tries === 0) return c.json<WinResponse>({ ok: false, reason: 'not-started' });
  const username = await currentUsername();
  const member = username ?? userId;
  if (player.solved) {
    // Idempotent: repairs a leaderboard row lost to a crash between the claim and the zAdd.
    await recordWin({ n, today, userId, username: member, moves: player.moves ?? moves.length, nowMs: Date.now() });
    return c.json<WinResponse>({
      ok: true,
      tries: player.tries,
      moves: player.moves ?? moves.length,
      streak: await getStreak(userId, today),
      results: await getResults(n, member),
    });
  }
  try {
    const verdict = await verifyWin(puzzleFor(n).fen, moves, withBudget(cachedReply(), Date.now() + VERIFY_BUDGET_MS));
    if (!verdict.ok) return c.json<WinResponse>(verdict);
    const { tries, streak } = await recordWin({
      n,
      today,
      userId,
      username: member,
      moves: verdict.moves,
      tries: body.tries,
      line: verdict.line,
      nowMs: Date.now(),
    });
    // The streak shows next to the player's name in the comments. Cosmetic, so a failure is only logged.
    if (n === today && username && streak.current >= 2) {
      await reddit
        .setUserFlair({ subredditName: context.subredditName, username, text: `${streak.current}-day streak` })
        .catch((e: unknown) => console.error('flair failed', e));
    }
    return c.json<WinResponse>({ ok: true, tries, moves: verdict.moves, streak, results: await getResults(n, member) });
  } catch (e) {
    if (!(e instanceof BusyError)) console.error('win failed', e);
    return c.json<WinResponse>({ ok: false, reason: 'busy' });
  }
});

api.post('/reply', async (c) => {
  const moves = (await readMoves(c.req.raw))?.moves;
  if (!moves) return c.json<ReplyResponse>({ ok: false, reason: 'illegal' });
  try {
    const n = puzzleN();
    return c.json(await nextReply(puzzleFor(n).fen, moves, withBudget(cachedReply(), Date.now() + VERIFY_BUDGET_MS)));
  } catch (e) {
    if (!(e instanceof BusyError)) console.error('reply failed', e);
    return c.json<ReplyResponse>({ ok: false, reason: 'busy' });
  }
});

api.get('/results', async (c) => {
  const n = puzzleN();
  const userId = context.userId;
  return c.json(await getResults(n, userId ? await memberName(userId) : null));
});

// The player's own choice, from a button on the result card. The text is built here from the stored win,
// never taken from the client, and the moves go in a spoiler tag.
api.post('/comment', async (c) => {
  const userId = context.userId;
  const postId = context.postId;
  if (!userId || !postId) return c.json<ActionResponse>({ ok: false });
  const n = puzzleN();
  const player = await getPlayer(n, userId);
  if (!player.solved) return c.json<ActionResponse>({ ok: false });
  if (!(await claimComment(n, userId))) return c.json<ActionResponse>({ ok: true }); // already posted
  try {
    const line = await getLine(n, userId);
    const text =
      `Solved #${shownNumber(n)} in ${plural(player.tries, 'try', 'tries')}, mate in ${plural(player.moves ?? 0, 'move', 'moves')}.` +
      (line ? `\n\nMy line: >!${lineText(puzzleFor(n).fen, line)}!<` : '');
    // Reddit's rule for score comments: a reply under the post's one stickied comment, out of the discussion's way.
    const parent = ((await stickyIdFor(n)) ?? postId) as typeof postId;
    const comment = await reddit.submitComment({ id: parent, text, runAs: 'USER' });
    await approveQuietly(comment, `result comment ${comment.id}`);
    // Until the app is approved, Reddit posts user actions from the app's account for everyone but the
    // owner, so say whose result it is.
    const username = await currentUsername();
    if (username && comment.authorName !== username) await comment.edit({ text: `${username}: ${text}` }).catch(() => {});
    return c.json<ActionResponse>({ ok: true });
  } catch (e) {
    console.error('comment failed', e);
    await unclaimComment(n, userId).catch(() => {});
    return c.json<ActionResponse>({ ok: false });
  }
});

api.post('/subscribe', async (c) => {
  const userId = context.userId;
  if (!userId) return c.json<ActionResponse>({ ok: false });
  try {
    await reddit.subscribeToCurrentSubreddit();
    await markSubscribed(userId); // Reddit has no "is subscribed" check, so remember it to hide the button
    return c.json<ActionResponse>({ ok: true });
  } catch (e) {
    console.error('subscribe failed', e);
    return c.json<ActionResponse>({ ok: false });
  }
});
