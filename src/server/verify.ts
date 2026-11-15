import { Chess, type Move } from 'chess.js';
import { MAX_WIN_MOVES, UCI_MOVE } from '../shared/constants';
import type { ReplyResponse } from '../shared/types';

export type Reply = (fen: string, deadlineMs?: number) => Promise<string>;
export class BusyError extends Error {}
export type Verdict =
  | { ok: true; moves: number; line: string[] } // line: both sides' moves, SAN
  | { ok: false; reason: 'illegal' | 'mismatch' | 'not-mate' | 'too-long' };

function play(chess: Chess, uci: string): Move | null {
  const m = UCI_MOVE.exec(uci);
  if (!m) return null;
  try {
    return chess.move({ from: m[1]!, to: m[2]!, promotion: m[3] });
  } catch {
    return null;
  }
}

export async function verifyWin(startFen: string, moves: string[], reply: Reply): Promise<Verdict> {
  if (moves.length === 0) return { ok: false, reason: 'not-mate' };
  if (moves.length > MAX_WIN_MOVES) return { ok: false, reason: 'too-long' };
  const chess = new Chess(startFen);
  for (const [i, uci] of moves.entries()) {
    if (!play(chess, uci)) return { ok: false, reason: i === 0 ? 'illegal' : 'mismatch' };
    if (chess.isCheckmate()) {
      return i === moves.length - 1 ? { ok: true, moves: moves.length, line: chess.history() } : { ok: false, reason: 'illegal' };
    }
    if (chess.isGameOver()) return { ok: false, reason: 'not-mate' };
    if (!play(chess, await reply(chess.fen()))) return { ok: false, reason: 'mismatch' };
    if (chess.isGameOver()) return { ok: false, reason: 'not-mate' };
  }
  return { ok: false, reason: 'not-mate' };
}

export async function nextReply(startFen: string, moves: string[], reply: Reply): Promise<ReplyResponse> {
  if (moves.length === 0 || moves.length > MAX_WIN_MOVES) return { ok: false, reason: 'illegal' };
  const chess = new Chess(startFen);
  for (const [i, uci] of moves.entries()) {
    if (chess.isGameOver() || !play(chess, uci)) return { ok: false, reason: 'illegal' };
    if (chess.isGameOver()) return i === moves.length - 1 ? { ok: false, reason: 'over' } : { ok: false, reason: 'illegal' };
    if (i < moves.length - 1) {
      if (!play(chess, await reply(chess.fen())) || chess.isGameOver()) return { ok: false, reason: 'illegal' };
    }
  }
  return { ok: true, move: await reply(chess.fen()) };
}

export function withBudget(reply: Reply, deadlineMs: number): Reply {
  return async (fen) => {
    if (Date.now() > deadlineMs) throw new BusyError('over budget');
    return reply(fen, deadlineMs);
  };
}
