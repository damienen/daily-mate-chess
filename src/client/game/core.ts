import { Chess, type Square } from 'chess.js';
import type { ResultsResponse, Streak, TryResponse, WinResponse } from '../../shared/types';
import type { Opponent } from '../engine';

// The rules and flow of one puzzle session, without React, a Worker or fetch: tests drive it directly.

export type Phase = 'playing' | 'thinking' | 'failed' | 'submitting' | 'won' | 'error';
export type FailKind = 'mated' | 'stalemate' | 'repetition' | 'fifty' | 'material' | 'unconfirmed' | 'rejected';
export type Promo = 'q' | 'r' | 'b' | 'n';
export type Win = { tries: number; moves: number; streak: Streak; results: ResultsResponse };

export type GameState = {
  fen: string;
  moves: string[]; // the player's moves this try, UCI
  sans: string[]; // both sides' moves this try, SAN
  tries: number; // tries counted so far, including the current one once it has a move
  started: boolean; // the current try has a move
  phase: Phase;
  fail: FailKind | null;
  error: string | null;
  lastMove: { from: string; to: string } | null;
  check: string | null; // square of the king in check
  promotion: { from: string; to: string } | null; // waiting for the player to pick a piece
  win: Win | null; // null when won without a server result (solved earlier, or practice)
  practice: boolean; // "play again for fun": records nothing
};

export type GameDeps = {
  fen: string;
  tries: number;
  solved: boolean;
  api: { tryStart(): Promise<TryResponse>; win(moves: string[], tries: number): Promise<WinResponse> };
  /** Makes the device opponent; called only when the board can be played (never for a solved puzzle). */
  opponent: () => Opponent;
  serverOpponent: () => Opponent;
  /** Waits between automatic busy retries; injectable so tests do not wait. */
  delay?: (ms: number) => Promise<void>;
  /** Shortest wait before the opponent's move shows; tests pass 0. */
  replyMinMs?: number;
  track?: { start(): void; interaction(action: string): void; end(r: { win: boolean; score: number }): void };
};

const BUSY_BACKOFF_MS = [500, 1500, 3000];
// A cached reply would land in the same instant as the player's move; give the eye time to follow both.
const REPLY_MIN_MS = 350;
const EMPTY_RESULTS: ResultsResponse = { players: 0, solved: 0, firstTryPct: null, dist: [0, 0, 0, 0, 0, 0], top: [], me: null };

/** Legal destination squares for the piece on `from`. */
export function legalTargets(fen: string, from: string): string[] {
  const to = new Chess(fen).moves({ square: from as Square, verbose: true }).map((m) => m.to);
  return [...new Set(to)];
}

function drawKind(c: Chess): FailKind {
  if (c.isStalemate()) return 'stalemate';
  if (c.isThreefoldRepetition()) return 'repetition';
  if (c.isDrawByFiftyMoves()) return 'fifty';
  return 'material';
}

const asMove = (from: string, to: string, promotion: string | undefined) =>
  promotion ? { from, to, promotion } : { from, to };

export function createGame(deps: GameDeps) {
  const { api, serverOpponent, track } = deps;
  const delay = deps.delay ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let opponent: Opponent | null = null;
  let onServer = false;
  let closed = false; // unmounted: no new engines from late callbacks
  let chess = new Chess(deps.fen);
  let journeyStarted = false;
  let tryId = 0; // bumps on restart, so a late opponent reply for an old try is dropped
  let tryStarted: Promise<void> = Promise.resolve();
  let retry: (() => void) | null = null;
  const listeners = new Set<() => void>();

  let state: GameState = {
    fen: deps.fen,
    moves: [],
    sans: [],
    tries: deps.tries,
    started: false,
    phase: deps.solved ? 'won' : 'playing',
    fail: null,
    error: null,
    lastMove: null,
    check: chess.inCheck() ? (chess.findPiece({ type: 'k', color: chess.turn() })[0] ?? null) : null,
    promotion: null,
    win: null,
    practice: false,
  };

  const set = (patch: Partial<GameState>) => {
    state = { ...state, ...patch };
    for (const l of listeners) l();
  };

  const position = () => {
    const turn = chess.turn();
    return {
      fen: chess.fen(),
      check: chess.inCheck() ? (chess.findPiece({ type: 'k', color: turn })[0] ?? null) : null,
    };
  };

  // The device engine is a convenience: if it can't start, errors or times out, our server plays instead.
  function switchToServer() {
    opponent?.dispose();
    opponent = serverOpponent();
    onServer = true;
  }
  function ensureOpponent(): Opponent {
    if (opponent) return opponent;
    try {
      const o = deps.opponent();
      opponent = o;
      o.ready.catch(() => {
        if (opponent === o) switchToServer();
      });
    } catch {
      switchToServer();
    }
    return opponent!;
  }

  const fail = (kind: FailKind) => set({ phase: 'failed', fail: kind });

  const error = (message: string, again: () => void) => {
    retry = again;
    set({ phase: 'error', error: message });
  };

  function askOpponent() {
    const id = tryId;
    set({ phase: 'thinking', error: null });
    const o = ensureOpponent();
    const pace = deps.replyMinMs ?? REPLY_MIN_MS;
    Promise.all([o.reply(chess.fen(), state.moves), pace ? new Promise((r) => setTimeout(r, pace)) : null]).then(
      ([uci]) => {
        if (id !== tryId) return;
        let san: string;
        try {
          san = chess.move(asMove(uci.slice(0, 2), uci.slice(2, 4), uci[4])).san;
        } catch {
          return error("The opponent's move didn't make sense.", askOpponent);
        }
        set({ ...position(), sans: [...state.sans, san], lastMove: { from: uci.slice(0, 2), to: uci.slice(2, 4) } });
        if (chess.isCheckmate()) fail('mated');
        else if (chess.isGameOver()) fail(drawKind(chess));
        else set({ phase: 'playing' });
      },
      (e: unknown) => {
        if (id !== tryId || closed) return;
        if ((e as { fatal?: boolean } | null)?.fatal) return fail('unconfirmed'); // retrying can't help
        if (o === opponent && !onServer) switchToServer();
        if (o !== opponent) return askOpponent(); // ask the replacement right away
        error("The opponent didn't answer.", askOpponent);
      },
    );
  }

  async function submit() {
    set({ phase: 'submitting', error: null });
    if (state.practice) return set({ phase: 'won' });
    const moves = state.moves;
    const win = () => api.win(moves, state.tries);
    let res: WinResponse;
    try {
      await tryStarted;
      res = await win();
      if (!res.ok && res.reason === 'not-started') {
        // The try's /api/try was lost on the way: count it now and send the win again.
        const t = await api.tryStart();
        if (t.tries > state.tries) set({ tries: t.tries });
        res = await win();
      }
      for (const ms of BUSY_BACKOFF_MS) {
        if (res.ok || res.reason !== 'busy') break;
        await delay(ms);
        res = await win();
      }
    } catch {
      return error("Couldn't reach the server to confirm your mate.", () => void submit());
    }
    if (res.ok) {
      set({ phase: 'won', win: { tries: res.tries, moves: res.moves, streak: res.streak, results: res.results } });
      track?.end({ win: true, score: res.tries });
    } else if (res.reason === 'logged-out') {
      set({
        phase: 'won',
        win: { tries: state.tries, moves: moves.length, streak: { current: 0, best: 0 }, results: EMPTY_RESULTS },
      });
      track?.end({ win: true, score: state.tries });
    } else if (res.reason === 'mismatch') {
      switchToServer();
      fail('unconfirmed');
    } else if (res.reason === 'busy') {
      error('The server is busy checking your mate.', () => void submit());
    } else if (res.reason === 'not-started') {
      error("We couldn't confirm that mate.", () => void submit());
    } else {
      fail('rejected'); // illegal, not-mate, too-long: sending it again can't help
    }
  }

  function commit(from: string, to: string, promotion?: Promo) {
    let san: string;
    try {
      san = chess.move(asMove(from, to, promotion)).san;
    } catch {
      return;
    }
    const first = !state.started;
    if (first && !state.practice) {
      if (!journeyStarted) track?.start();
      journeyStarted = true;
      const id = tryId;
      tryStarted = api.tryStart().then(
        (r) => {
          if (id === tryId && r.tries > 0) set({ tries: r.tries });
        },
        () => {}, // the win request reports a try that never got counted
      );
    }
    set({
      ...position(),
      moves: [...state.moves, from + to + (promotion ?? '')],
      sans: [...state.sans, san],
      lastMove: { from, to },
      started: true,
      tries: first && !state.practice ? state.tries + 1 : state.tries,
      promotion: null,
    });
    if (chess.isCheckmate()) void submit();
    else if (chess.isGameOver()) fail(drawKind(chess));
    else askOpponent();
  }

  function reset(practice: boolean) {
    tryId++;
    chess = new Chess(deps.fen);
    retry = null;
    set({
      ...position(),
      moves: [],
      sans: [],
      started: false,
      phase: 'playing',
      fail: null,
      error: null,
      lastMove: null,
      promotion: null,
      practice,
    });
  }

  return {
    get: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    /** Called by the board with a legal from/to; asks for a piece first when a pawn promotes. */
    move(from: string, to: string) {
      if (state.phase !== 'playing') return;
      const promotes = chess
        .moves({ square: from as Square, verbose: true })
        .some((m) => m.to === to && m.promotion);
      if (promotes) set({ promotion: { from, to } });
      else commit(from, to);
    },
    promote(piece: Promo | null) {
      const p = state.promotion;
      if (!p) return;
      if (piece) commit(p.from, p.to, piece);
      else set({ promotion: null });
    },
    restart() {
      if (state.phase === 'submitting' || (state.phase === 'won' && !state.practice)) return;
      if (!state.practice) track?.interaction('restart');
      reset(state.practice);
    },
    playAgain() {
      if (state.phase !== 'won') return;
      reset(true);
      ensureOpponent();
    },
    /** Starts the device engine early, unless the puzzle is already solved and not being replayed. */
    warmUp() {
      closed = false;
      if (state.phase !== 'won' || state.practice) ensureOpponent();
    },
    retry() {
      if (state.phase !== 'error' || !retry) return;
      const again = retry;
      retry = null;
      again();
    },
    dispose() {
      closed = true;
      opponent?.dispose();
      opponent = null;
      onServer = false;
    },
  };
}
