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
  results: { players: 1, solved: 1, firstTryPct: 100, dist: [1, 0, 0, 0, 0, 0], top: [], me: null },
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
    opponent: () => scripted(REPLIES),
    serverOpponent: () => scripted([]),
    delay: vi.fn(async () => {}),
    replyMinMs: 0,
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
    expect(api.win).toHaveBeenCalledWith(WIN, 1);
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

  it.each([
    ['material', '4k3/8/8/8/8/8/4q3/4K3 w - - 0 1', ['e1e2'], []],
    ['fifty', '7k/8/8/8/8/8/R7/K7 w - - 99 80', ['a2b2'], []],
    [
      'repetition',
      '7k/8/8/8/8/8/P7/K7 w - - 0 1',
      ['a1b1', 'b1a1', 'a1b1', 'b1a1'],
      ['h8g8', 'g8h8', 'h8g8', 'g8h8'],
    ],
  ])('a %s draw fails the try', async (kind, fen, moves, replies) => {
    const { game, api } = setup({ fen, opponent: () => scripted(replies) });
    await play(game, moves);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe(kind);
    expect(api.win).not.toHaveBeenCalled();
  });

  it.each([
    ['castling', 'k7/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1', 'a8b8', 'O-O'],
    ['en passant', '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6', 'e8f7', 'exd6'],
  ])('%s is played with the chess.js rules', async (_name, fen, move, reply, san) => {
    const { game } = setup({ fen, opponent: () => scripted([reply]) });
    await play(game, [move]);
    expect(game.get().sans[0]).toBe(san);
    expect(game.get().moves).toEqual([move]);
    expect(game.get().phase).toBe('playing');
  });

  it('being mated by the opponent fails the try', async () => {
    const { game } = setup({
      fen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2',
      opponent: () => scripted(['d8h4']),
    });
    await play(game, ['g2g4']);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe('mated');
    expect(game.get().check).toBe('e1');
  });

  it('counts a try once, on its first move, and not on restart without a move', async () => {
    const { game, api } = setup({ opponent: () => scripted(['a6b7', 'a6b7', 'a6b7']) });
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
    expect(api.win).toHaveBeenLastCalledWith(WIN, 1);
    expect(game.get().phase).toBe('won');
  });

  it('retries busy automatically up to 3 times, backing off 0.5 s, 1.5 s, 3 s', async () => {
    const { game, api, deps } = setup();
    const busy: WinResponse = { ok: false, reason: 'busy' };
    api.win.mockResolvedValueOnce(busy).mockResolvedValueOnce(busy).mockResolvedValueOnce(busy);
    await play(game, WIN);
    expect(api.win).toHaveBeenCalledTimes(4);
    expect(game.get().phase).toBe('won');
    expect(vi.mocked(deps.delay!).mock.calls).toEqual([[500], [1500], [3000]]);

    const again = setup();
    again.api.win.mockResolvedValue(busy);
    await play(again.game, WIN);
    expect(again.api.win).toHaveBeenCalledTimes(4);
    expect(again.game.get().phase).toBe('error');
  });

  it('mismatch fails as unconfirmed and the next try uses the server opponent', async () => {
    const server = scripted(['a6b7']);
    const local = scripted(REPLIES);
    const { game, api } = setup({ opponent: () => local, serverOpponent: () => server });
    api.win.mockResolvedValueOnce({ ok: false, reason: 'mismatch' });
    await play(game, WIN);
    expect(game.get().phase).toBe('failed');
    expect(game.get().fail).toBe('unconfirmed');
    game.restart();
    await play(game, ['b4a5']);
    expect(server.reply).toHaveBeenCalledWith(expect.any(String), ['b4a5']);
    expect(local.reply).toHaveBeenCalledTimes(2);
  });

  it('a device engine failure switches to the server opponent without an error', async () => {
    const local = scripted(REPLIES);
    local.reply.mockRejectedValueOnce(new Error('worker died'));
    const server = scripted(['a6b7']);
    const { game } = setup({ opponent: () => local, serverOpponent: () => server });
    await play(game, ['b4a5']);
    expect(server.reply).toHaveBeenCalledWith(expect.any(String), ['b4a5']);
    expect(local.dispose).toHaveBeenCalled();
    expect(game.get().phase).toBe('playing');
    expect(game.get().sans).toEqual(['Qa5+', 'Kb7']);
  });

  it('an engine that never gets ready, or cannot be made, is replaced by the server opponent', async () => {
    const local = scripted(REPLIES);
    Object.assign(local, { ready: Promise.reject(new Error('no worker')) });
    const server = scripted(['a6b7']);
    const a = setup({ opponent: () => local, serverOpponent: () => server });
    a.game.warmUp();
    await flush();
    await play(a.game, ['b4a5']);
    expect(local.reply).not.toHaveBeenCalled();
    expect(server.reply).toHaveBeenCalledTimes(1);

    const server2 = scripted(['a6b7']);
    const b = setup({ opponent: () => { throw new Error('Worker blocked'); }, serverOpponent: () => server2 });
    await play(b.game, ['b4a5']);
    expect(server2.reply).toHaveBeenCalledTimes(1);
    expect(b.game.get().phase).toBe('playing');
  });

  it('a server opponent failure goes to error, and retry asks again', async () => {
    const local = scripted([]);
    local.reply.mockRejectedValue(new Error('worker died'));
    const server = scripted(REPLIES);
    server.reply.mockRejectedValueOnce(new Error('offline'));
    const { game } = setup({ opponent: () => local, serverOpponent: () => server });
    await play(game, ['b4a5']);
    expect(game.get().phase).toBe('error');
    game.retry();
    await flush();
    expect(server.reply).toHaveBeenCalledTimes(2);
    expect(game.get().phase).toBe('playing');
  });

  it('makes no engine for a solved puzzle until play again', () => {
    const make = vi.fn(() => scripted(REPLIES));
    const { game } = setup({ solved: true, tries: 1, opponent: make });
    game.warmUp();
    expect(make).not.toHaveBeenCalled();
    game.playAgain();
    expect(make).toHaveBeenCalledTimes(1);
  });

  it('not-started: counts the lost try and sends the win again', async () => {
    const { game, api } = setup();
    api.win.mockResolvedValueOnce({ ok: false, reason: 'not-started' });
    await play(game, WIN);
    expect(api.tryStart).toHaveBeenCalledTimes(2);
    expect(api.win).toHaveBeenCalledTimes(2);
    expect(game.get().phase).toBe('won');

    const again = setup();
    again.api.win.mockResolvedValue({ ok: false, reason: 'not-started' });
    await play(again.game, WIN);
    expect(again.api.win).toHaveBeenCalledTimes(2);
    expect(again.game.get().phase).toBe('error');
  });

  it('a rejected mate fails the try instead of offering a retry that cannot work', async () => {
    for (const reason of ['illegal', 'not-mate', 'too-long'] as const) {
      const { game, api } = setup();
      api.win.mockResolvedValue({ ok: false, reason });
      await play(game, WIN);
      expect(api.win).toHaveBeenCalledTimes(1);
      expect(game.get().phase).toBe('failed');
      expect(game.get().fail).toBe('rejected');
    }
  });

  it('asks for a promotion piece before committing the move', async () => {
    const { game } = setup({ fen: '8/4P3/8/8/8/k7/8/K7 w - - 0 1', opponent: () => scripted(['a3b3']) });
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

describe('server opponent refusals', () => {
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
});
