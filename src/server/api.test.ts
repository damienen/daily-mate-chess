import { createDevvitTest } from '@devvit/test/server/vitest';
import { reddit, redis } from '@devvit/web/server';
import { Chess } from 'chess.js';
import { afterEach, expect, vi } from 'vitest';
import { EPOCH_MS } from '../shared/constants';
import { createApp } from './app';
import type { Engine } from './engine';
import { POOL } from './puzzles';

const test = createDevvitTest();
afterEach(() => vi.useRealTimers());

// POOL[0] (id 001wR) solver line, from tools/puzzles/data/solutions.json.
const LINE = ['b4a5', 'a6b7', 'c4d6', 'b7a8', 'a5d8'];
const MOVES = [LINE[0]!, LINE[2]!, LINE[4]!];

/** Scripted opponent: fen after each player move -> the recorded reply. */
function stubEngine(onCall?: () => void): Engine {
  const replies = new Map<string, string>();
  const c = new Chess(POOL[0]!.fen);
  for (let i = 0; i + 1 < LINE.length; i += 2) {
    c.move(LINE[i]!);
    replies.set(c.fen(), LINE[i + 1]!);
    c.move(LINE[i + 1]!);
  }
  return {
    bestMove: async (fen) => {
      onCall?.();
      const r = replies.get(fen);
      if (!r) throw new Error(`unscripted ${fen}`);
      return r;
    },
    close: () => {},
  };
}

const post = (app: ReturnType<typeof createApp>, path: string, body?: unknown) =>
  app.request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });

function setup(onCall?: () => void) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(EPOCH_MS + 5000); // today = puzzle 0 = POOL[0]
  return createApp({ createEngine: () => stubEngine(onCall) });
}

test('init -> try -> win, then the same win again', async () => {
  const app = setup();
  const init = await (await app.request('/api/init')).json();
  expect(init).toMatchObject({ n: 0, today: 0, fen: POOL[0]!.fen, loggedIn: true, player: { tries: 0, solved: false } });
  expect(await (await post(app, '/api/try')).json()).toEqual({ tries: 1 });
  const w = await (await post(app, '/api/win', { moves: MOVES })).json();
  expect(w).toMatchObject({ ok: true, tries: 1, moves: 3, streak: { current: 1, best: 1 } });
  expect(w.results).toMatchObject({ players: 1, solved: 1, firstTryPct: 100 });
  expect(w.results.me).toMatchObject({ rank: 1, tries: 1, moves: 3 });
  const again = await (await post(app, '/api/win', { moves: ['a1a2'] })).json();
  expect(again).toMatchObject({ ok: true, tries: 1, moves: 3 });
  expect(await (await app.request('/api/results')).json()).toMatchObject({ solved: 1 });
});

test('win without a try is not-started', async () => {
  const app = setup();
  expect(await (await post(app, '/api/win', { moves: MOVES })).json()).toEqual({ ok: false, reason: 'not-started' });
});

test('malformed body is illegal', async () => {
  const app = setup();
  await post(app, '/api/try');
  for (const body of [{ moves: 'e2e4' }, { moves: [1] }, { moves: ['Qh7'] }, {}, { moves: Array(41).fill('e2e4') }]) {
    expect(await (await post(app, '/api/win', body)).json()).toEqual({ ok: false, reason: 'illegal' });
  }
  expect(await (await post(app, '/api/reply', { moves: ['zz'] })).json()).toEqual({ ok: false, reason: 'illegal' });
});

test('over budget answers busy; retry resumes from the cache', async () => {
  let first = true;
  const app = setup(() => {
    if (first) {
      first = false;
      vi.setSystemTime(Date.now() + 30_000);
    }
  });
  await post(app, '/api/try');
  expect(await (await post(app, '/api/win', { moves: MOVES })).json()).toEqual({ ok: false, reason: 'busy' });
  expect(await (await post(app, '/api/win', { moves: MOVES })).json()).toMatchObject({ ok: true, tries: 1 });
});

test('reply returns the opponent move', async () => {
  const app = setup();
  expect(await (await post(app, '/api/reply', { moves: [MOVES[0]] })).json()).toEqual({ ok: true, move: LINE[1] });
});

test('me is present when the username lookup returns undefined', async () => {
  vi.spyOn(reddit, 'getCurrentUsername').mockResolvedValue(undefined);
  const app = setup();
  await post(app, '/api/try');
  const w = await (await post(app, '/api/win', { moves: MOVES })).json();
  expect(w.results.me).toMatchObject({ rank: 1 });
  expect((await (await app.request('/api/results')).json()).me).toMatchObject({ rank: 1 });
});

test('a plain engine error answers busy, not 500', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(EPOCH_MS + 5000);
  const app = createApp({ createEngine: () => ({ bestMove: async () => { throw new Error('wasm died'); }, close: () => {} }) });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await post(app, '/api/try');
  expect(await (await post(app, '/api/win', { moves: MOVES })).json()).toEqual({ ok: false, reason: 'busy' });
  expect(await (await post(app, '/api/reply', { moves: [MOVES[0]] })).json()).toEqual({ ok: false, reason: 'busy' });
});

test('retrying a win repairs a lost leaderboard row without recounting stats', async () => {
  const app = setup();
  await post(app, '/api/try');
  // claim taken (moves/at/solved written) but the lb row and stats never landed
  await redis.hSet('u:0:t2_testuser', { moves: '3', at: String(Date.now()), solved: '1' });
  const w = await (await post(app, '/api/win', { moves: MOVES })).json();
  expect(w).toMatchObject({ ok: true, tries: 1, moves: 3 });
  expect(w.results.top).toHaveLength(1);
  expect(w.results.me).toMatchObject({ rank: 1, tries: 1, moves: 3 });
  expect(w.results.solved).toBe(0); // stats are not incremented by a repair
});

test('init still answers when the username lookup throws', async () => {
  vi.spyOn(reddit, 'getCurrentUsername').mockRejectedValue(new Error('reddit down'));
  const app = setup();
  const res = await app.request('/api/init');
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ username: null, fen: POOL[0]!.fen, par: 3 });
});
