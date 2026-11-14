import { expect, it, vi } from 'vitest';
import type { Opponent } from '../engine';
import { createGame } from './core';

const PUZZLE = '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27';
const flush = () => new Promise((r) => setTimeout(r, 0));

// A server opponent that answers like serverOpponent() does: errors carry `fatal` unless the reason is busy.
const failing = (fatal: boolean): Opponent => ({
  ready: Promise.resolve(),
  reply: vi.fn(async () => {
    throw Object.assign(new Error('Server opponent'), { fatal });
  }),
  dispose: vi.fn(),
});

const broken: Opponent = { ready: Promise.resolve(), reply: vi.fn(async () => { throw new Error('worker died'); }), dispose: vi.fn() };

const start = (opp: Opponent) => {
  const game = createGame({
    fen: PUZZLE,
    tries: 0,
    solved: false,
    api: { tryStart: async () => ({ tries: 1 }), win: vi.fn() },
    opponent: () => broken, // the device engine dies first, then the server takes over
    serverOpponent: () => opp,
    delay: async () => {},
  });
  game.move('b4', 'a5');
  return game;
};

it('a non-busy refusal from the server opponent ends the try as unconfirmed', async () => {
  const game = start(failing(true));
  await flush();
  expect(game.get().phase).toBe('failed');
  expect(game.get().fail).toBe('unconfirmed');
});

it('a busy server opponent keeps the retry path', async () => {
  const game = start(failing(false));
  await flush();
  expect(game.get().phase).toBe('error');
});
