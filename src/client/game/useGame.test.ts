import { describe, expect, it, vi } from 'vitest';
import type { TryResponse, WinResponse } from '../../shared/types';
import type { Opponent } from '../engine';
import { createGame, type GameDeps } from './core';

// POOL[0]: White mates in 3. Player and opponent moves from the puzzle pipeline's solution line.
const PUZZLE = '6nr/p4p1p/k1p5/1p6/1QN5/2P1P3/4KPqP/8 w - - 0 27';
const WIN = ['b4a5', 'c4d6', 'a5d8'];
const REPLIES = ['a6b7', 'b7a8'];

const flush = () => new Promise((r) => setTimeout(r, 0));

const okWin: WinResponse = {
  ok: true,
  tries: 1,
  moves: 3,
  streak: { current: 1, best: 1 },
  results: { players: 1, solved: 1, firstTryPct: 100, medianTries: 1, top: [], me: null },
};

function scripted(replies: string[]): Opponent & { reply: ReturnType<typeof vi.fn> } {
  let i = 0;
  return { ready: Promise.resolve(), reply: vi.fn(async () => replies[i++]!), dispose: vi.fn() };
}

function setup(over: Partial<GameDeps> = {}) {
  const api = {
    tryStart: vi.fn(async (): Promise<TryResponse> => ({ tries: 1 })),
    win: vi.fn(async (): Promise<WinResponse> => okWin),
  };
  const deps: GameDeps = {
    fen: PUZZLE,
    tries: 0,
    solved: false,
    api,
    opponent: scripted(REPLIES),
    serverOpponent: () => scripted([]),
    ...over,
  };
  return { game: createGame(deps), api: deps.api as typeof api, deps };
}

async function play(game: ReturnType<typeof createGame>, uci: string[]) {
  for (const m of uci) {
    game.move(m.slice(0, 2), m.slice(2, 4));
    await flush();
  }
}

describe('game core', () => {
  it('plays a scripted win and sends the exact UCI list', async () => {
    const { game, api } = setup();
    expect(game.get().phase).toBe('playing');
    await play(game, WIN);
    expect(api.win).toHaveBeenCalledWith(WIN);
    expect(game.get().phase).toBe('won');
    expect(game.get().win).toEqual({ tries: 1, moves: 3, streak: okWin.ok && okWin.streak, results: okWin.ok && okWin.results });
    expect(game.get().sans).toEqual(['Qa5+', 'Kb7', 'Nd6+', 'Ka8', 'Qd8#']);
  });

  it('a stalemating move fails the try', async () => {
    const { game, api } = setup({ fen: 'k7/8/1Q6/8/8/8/8/7K w - - 0 1' });
    await play(game, ['b6c7']);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe('stalemate');
    expect(api.win).not.toHaveBeenCalled();
  });

  it('being mated by the opponent fails the try', async () => {
    const { game } = setup({
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
      opponent: scripted(['d8h4']),
    });
    await play(game, ['g2g4']);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe('mated');
    expect(game.get().check).toBe('e1');
  });

  it('counts a try once, on its first move, and not on restart without a move', async () => {
    const { game, api } = setup({ opponent: scripted(['a6b7', 'a6b7', 'a6b7']) });
    expect(game.get().tries).toBe(0);
    game.restart();
    await flush();
    expect(api.tryStart).not.toHaveBeenCalled();
    await play(game, ['b4a5']);
    expect(api.tryStart).toHaveBeenCalledTimes(1);
    expect(game.get().tries).toBe(1);
    game.restart();
    game.restart();
    await play(game, ['b4a5']);
    expect(api.tryStart).toHaveBeenCalledTimes(2);
  });

  it('a failed win request goes to error with moves kept, and retry resends', async () => {
    const { game, api } = setup();
    api.win.mockRejectedValueOnce(new Error('offline'));
    await play(game, WIN);
    expect(game.get().phase).toBe('error');
    expect(game.get().moves).toEqual(WIN);
    game.retry();
    await flush();
    expect(api.win).toHaveBeenCalledTimes(2);
    expect(api.win).toHaveBeenLastCalledWith(WIN);
    expect(game.get().phase).toBe('won');
  });

  it('retries busy automatically up to 3 times', async () => {
    const { game, api } = setup();
    const busy: WinResponse = { ok: false, reason: 'busy' };
    api.win.mockResolvedValueOnce(busy).mockResolvedValueOnce(busy).mockResolvedValueOnce(busy);
    await play(game, WIN);
    expect(api.win).toHaveBeenCalledTimes(4);
    expect(game.get().phase).toBe('won');

    const again = setup();
    again.api.win.mockResolvedValue(busy);
    await play(again.game, WIN);
    expect(again.api.win).toHaveBeenCalledTimes(4);
    expect(again.game.get().phase).toBe('error');
  });

  it('mismatch fails as unconfirmed and the next try uses the server opponent', async () => {
    const server = scripted(['a6b7']);
    const local = scripted(REPLIES);
    const { game, api } = setup({ opponent: local, serverOpponent: () => server });
    api.win.mockResolvedValueOnce({ ok: false, reason: 'mismatch' });
    await play(game, WIN);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe('unconfirmed');
    game.restart();
    await play(game, ['b4a5']);
    expect(server.reply).toHaveBeenCalledWith(expect.any(String), ['b4a5']);
    expect(local.reply).toHaveBeenCalledTimes(2);
  });

  it('an opponent failure goes to error, and retry asks again', async () => {
    const opponent = scripted(REPLIES);
    opponent.reply.mockRejectedValueOnce(new Error('worker died'));
    const { game } = setup({ opponent });
    await play(game, ['b4a5']);
    expect(game.get().phase).toBe('error');
    game.retry();
    await flush();
    expect(opponent.reply).toHaveBeenCalledTimes(2);
    expect(game.get().phase).toBe('playing');
    expect(game.get().sans).toEqual(['Qa5+', 'Kb7']);
  });

  it('asks for a promotion piece before committing the move', async () => {
    const { game } = setup({ fen: '8/4P3/8/8/8/k7/8/K7 w - - 0 1', opponent: scripted(['a3b3']) });
    game.move('e7', 'e8');
    expect(game.get().promotion).toEqual({ from: 'e7', to: 'e8' });
    expect(game.get().moves).toEqual([]);
    game.promote('r');
    await flush();
    expect(game.get().moves).toEqual(['e7e8r']);
    expect(game.get().phase).toBe('playing');
  });

  it('a logged-out win shows the local try count and moves', async () => {
    const { game, api } = setup();
    api.tryStart.mockResolvedValue({ tries: 0 });
    api.win.mockResolvedValue({ ok: false, reason: 'logged-out' });
    await play(game, WIN);
    expect(game.get().phase).toBe('won');
    expect(game.get().win).toMatchObject({ tries: 1, moves: 3 });
  });

  it('play again for fun records nothing', async () => {
    const { game, api } = setup({ solved: true, tries: 2 });
    expect(game.get().phase).toBe('won');
    game.playAgain();
    await play(game, WIN);
    expect(api.tryStart).not.toHaveBeenCalled();
    expect(api.win).not.toHaveBeenCalled();
    expect(game.get().phase).toBe('won');
  });
});
