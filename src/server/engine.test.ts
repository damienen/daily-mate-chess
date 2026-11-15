import { expect, test, vi } from 'vitest';
import { BusyError } from './verify';
import { bestMove, createSearcher, type EngineLike } from './engine';

const SPIKE = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
const FENS = [
  SPIKE,
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
  '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
  '2r3k1/5ppp/8/8/8/8/5PPP/2R3K1 b - - 0 1',
  'r3k2r/pppq1ppp/2n2n2/3pp3/3PP3/2N2N2/PPPQ1PPP/R3K2R w KQkq - 0 1',
];

test('known moves match the on-Reddit spike', { timeout: 30000 }, async () => {
  expect(await bestMove(SPIKE)).toBe('g8f6');
  expect(await bestMove(FENS[1]!)).toBe('e2e4');
  expect(await bestMove(FENS[3]!)).toBe('d1d8');
});

// A second Stockfish in one process returns stale answers, so "fresh vs reused" is checked
// through the shared instance: order and repetition must not change a move.
test('deterministic: forward, reverse and repeated calls agree', { timeout: 120000 }, async () => {
  const forward: string[] = [];
  for (const fen of FENS) forward.push(await bestMove(fen));
  const reverse: string[] = [];
  for (const fen of [...FENS].reverse()) reverse.unshift(await bestMove(fen));
  expect(reverse).toEqual(forward);
  for (const [i, fen] of FENS.entries()) {
    expect(await bestMove(fen)).toBe(forward[i]);
    expect(await bestMove(fen)).toBe(forward[i]);
  }
  for (const m of forward) expect(m).toMatch(/^[a-h][1-8][a-h][1-8][qrbn]?$/);
});

test('concurrent calls are serialised', { timeout: 60000 }, async () => {
  const [a, b, c] = await Promise.all([bestMove(SPIKE), bestMove(FENS[3]!), bestMove(SPIKE)]);
  expect([a, b, c]).toEqual(['g8f6', 'd1d8', 'g8f6']);
});

test('a late bestmove from a timed-out search is never attributed to the next search', async () => {
  vi.useFakeTimers();
  try {
    let stray = false;
    const fake: EngineLike = {
      listener: null,
      processCommand(cmd) {
        const say = (l: string) => fake.listener?.(l);
        if (cmd === 'stop') stray = true;
        else if (cmd === 'isready') {
          if (stray) say('bestmove a1a1'); // the stopped search finishes before readyok
          stray = false;
          say('readyok');
        } else if (cmd.startsWith('go') && ++goes > 1) say('bestmove e2e4');
      },
    };
    let goes = 0; // the first search never answers
    const search = createSearcher(() => fake);
    const first = search('fen-1');
    const second = search('fen-2');
    const firstResult = first.catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await firstResult).toBeInstanceOf(BusyError);
    expect(await second).toBe('e2e4');
  } finally {
    vi.useRealTimers();
  }
});

test('a stopped search that answers after readyok is still not attributed to the next search', async () => {
  vi.useFakeTimers();
  try {
    let goes = 0;
    const fake: EngineLike = {
      listener: null,
      processCommand(cmd) {
        const say = (l: string) => fake.listener?.(l);
        if (cmd === 'isready') {
          say('readyok');
          if (goes === 1) queueMicrotask(() => say('bestmove a1a1')); // the stopped search answers late
        } else if (cmd.startsWith('go') && ++goes > 1) say('bestmove e2e4');
      },
    };
    const search = createSearcher(() => fake);
    const first = search('fen-1').catch((err: unknown) => err);
    const second = search('fen-2');
    await vi.advanceTimersByTimeAsync(8000);
    expect(await first).toBeInstanceOf(BusyError);
    expect(await second).toBe('e2e4');
  } finally {
    vi.useRealTimers();
  }
});

test('a queued search whose deadline has passed is rejected without searching', async () => {
  vi.useFakeTimers();
  try {
    const sent: string[] = [];
    let release = () => {};
    const fake: EngineLike = {
      listener: null,
      processCommand(cmd) {
        sent.push(cmd);
        if (cmd === 'isready') fake.listener?.('readyok');
        else if (cmd.startsWith('go')) release = () => fake.listener?.('bestmove e2e4'); // answers only when released
      },
    };
    const search = createSearcher(() => fake);
    const blocker = search('fen-1');
    const queued = search('fen-2', Date.now() + 1000);
    const result = queued.catch((err: unknown) => err);
    await vi.advanceTimersByTimeAsync(2000); // the deadline passes while fen-2 is still queued
    release();
    expect(await blocker).toBe('e2e4');
    expect(await result).toBeInstanceOf(BusyError);
    expect(sent.filter((c) => c === 'isready')).toHaveLength(1); // fen-2 never reached the engine
    expect(sent.filter((c) => c.startsWith('go'))).toHaveLength(1);
  } finally {
    vi.useRealTimers();
  }
});
