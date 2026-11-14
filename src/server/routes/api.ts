import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import { MAX_WIN_MOVES, VERIFY_BUDGET_MS } from '../../shared/constants';
import { puzzleNumber } from '../../shared/daily';
import { isValidFenBoard } from '../../shared/fen';
import type { InitResponse, ReplyResponse, TryResponse, WinResponse } from '../../shared/types';
import type { Engine } from '../engine';
import { puzzleFor } from '../puzzles';
import { cachedReply } from '../replies';
import { getPlayer, getResults, getStreak, recordTry, recordWin } from '../store';
import { BusyError, nextReply, verifyWin, withBudget } from '../verify';

const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;

async function readMoves(req: Request): Promise<string[] | null> {
  const body: unknown = await req.json().catch(() => null);
  const moves = (body as { moves?: unknown } | null)?.moves;
  if (!Array.isArray(moves) || moves.length > MAX_WIN_MOVES) return null;
  return moves.every((m) => typeof m === 'string' && UCI.test(m)) ? (moves as string[]) : null;
}

/** A Reddit API hiccup must not break the game: an unknown username is just null. */
const currentUsername = () => reddit.getCurrentUsername().then((u) => u ?? null, () => null);

/** One name for the leaderboard member and the `me` lookup: the username, else the user id. */
const memberName = async (userId: string) => (await currentUsername()) ?? userId;

export function createApi(deps: { createEngine: () => Engine }) {
  const api = new Hono();

  const puzzleN = (today: number) => {
    const n = (context.postData as { n?: unknown } | undefined)?.n;
    return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : today;
  };

  api.get('/init', async (c) => {
    const today = puzzleNumber(Date.now());
    const n = puzzleN(today);
    const p = puzzleFor(n);
    // Posts are tied to POOL[n % length]; a reordered pool would show the wrong board in the feed card.
    const posted = (context.postData as { fen?: unknown } | undefined)?.fen;
    if (typeof posted === 'string' && isValidFenBoard(posted) && posted !== p.fen)
      console.error('puzzle pool changed: post fen differs from the pool for n =', n);
    const userId = context.userId;
    const username = userId ? await currentUsername() : null;
    const res: InitResponse = {
      n,
      fen: p.fen,
      side: p.side,
      par: p.par,
      today,
      loggedIn: userId !== undefined,
      username,
      player: userId ? await getPlayer(n, userId) : { tries: 0, solved: false, moves: null },
      streak: userId ? await getStreak(userId, today) : { current: 0, best: 0 },
    };
    return c.json(res);
  });

  api.post('/try', async (c) => {
    const userId = context.userId;
    const tries = userId ? await recordTry(puzzleN(puzzleNumber(Date.now())), userId) : 0;
    return c.json<TryResponse>({ tries });
  });

  api.post('/win', async (c) => {
    const userId = context.userId;
    if (!userId) return c.json<WinResponse>({ ok: false, reason: 'logged-out' });
    const moves = await readMoves(c.req.raw);
    if (!moves) return c.json<WinResponse>({ ok: false, reason: 'illegal' });
    const today = puzzleNumber(Date.now());
    const n = puzzleN(today);
    const player = await getPlayer(n, userId);
    if (player.tries === 0) return c.json<WinResponse>({ ok: false, reason: 'not-started' });
    const member = await memberName(userId);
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
    const engine = deps.createEngine();
    try {
      const verdict = await verifyWin(
        puzzleFor(n).fen,
        moves,
        withBudget(cachedReply(engine), Date.now() + VERIFY_BUDGET_MS),
      );
      if (!verdict.ok) return c.json<WinResponse>(verdict);
      const { tries, streak } = await recordWin({
        n,
        today,
        userId,
        username: member,
        moves: verdict.moves,
        nowMs: Date.now(),
      });
      return c.json<WinResponse>({
        ok: true,
        tries,
        moves: verdict.moves,
        streak,
        results: await getResults(n, member),
      });
    } catch (e) {
      if (!(e instanceof BusyError)) console.error('win failed', e);
      return c.json<WinResponse>({ ok: false, reason: 'busy' });
    } finally {
      engine.close();
    }
  });

  api.post('/reply', async (c) => {
    const moves = await readMoves(c.req.raw);
    if (!moves) return c.json<ReplyResponse>({ ok: false, reason: 'illegal' });
    const engine = deps.createEngine();
    try {
      const n = puzzleN(puzzleNumber(Date.now()));
      return c.json(
        await nextReply(puzzleFor(n).fen, moves, withBudget(cachedReply(engine), Date.now() + VERIFY_BUDGET_MS)),
      );
    } catch (e) {
      if (!(e instanceof BusyError)) console.error('reply failed', e);
      return c.json<ReplyResponse>({ ok: false, reason: 'busy' });
    } finally {
      engine.close();
    }
  });

  api.get('/results', async (c) => {
    const n = puzzleN(puzzleNumber(Date.now()));
    const userId = context.userId;
    return c.json(await getResults(n, userId ? await memberName(userId) : null));
  });

  return api;
}
