import { engineCommands } from '../shared/constants';
import { api } from './api';

/** Something that answers the player's move. Replies are a pure function of the position. */
export type Opponent = { readonly ready: Promise<void>; reply(fen: string, moves: string[]): Promise<string>; dispose(): void };

const READY_MS = 15_000;
const SEARCH_MS = 20_000;

/**
 * Stockfish in a Web Worker on the device. Searches run one at a time; `moves` is not needed.
 * Never throws: if the worker cannot start, errors, or times out, it is terminated and every pending and
 * later call rejects, so the game can switch to the server opponent. A late reply can never answer the
 * next search because a timed-out worker is gone.
 */
export function localOpponent(): Opponent {
  let worker: Worker | null = null;
  let waiting: { prefix: string; resolve: (line: string) => void; reject: (e: Error) => void } | null = null;
  let broken: Error | null = null;

  const fail = (err: Error) => {
    broken ??= err;
    worker?.terminate();
    waiting?.reject(err);
    waiting = null;
  };

  try {
    worker = new Worker('/stockfish-19-lite-single.js');
    worker.onmessage = (e: MessageEvent) => {
      const line = String(e.data);
      if (waiting && line.startsWith(waiting.prefix)) {
        const w = waiting;
        waiting = null;
        w.resolve(line);
      }
    };
    worker.onerror = (e) => fail(new Error(`Engine failed: ${e.message}`));
  } catch {
    broken = new Error('Engine could not start');
  }

  const send = (commands: string[], prefix: string, ms: number) =>
    new Promise<string>((resolve, reject) => {
      if (broken || !worker) return reject(broken ?? new Error('Engine could not start'));
      const timer = setTimeout(() => fail(new Error('Engine timed out')), ms);
      waiting = {
        prefix,
        resolve: (l) => (clearTimeout(timer), resolve(l)),
        reject: (err) => (clearTimeout(timer), reject(err)),
      };
      for (const c of commands) worker.postMessage(c);
    });

  const ready = send(['uci', 'isready'], 'readyok', READY_MS).then(() => undefined);
  ready.catch(() => {}); // the game watches `ready`, and reply() rejects too
  let queue: Promise<unknown> = ready;

  return {
    ready,
    reply(fen) {
      const next = queue.then(async () => {
        const best = (await send(engineCommands(fen), 'bestmove', SEARCH_MS)).split(' ')[1];
        if (!best || best === '(none)') throw new Error('Engine found no move');
        return best;
      });
      queue = next.catch(() => {});
      return next;
    },
    dispose: () => fail(new Error('Engine closed')),
  };
}

/** The same engine on the server (cached). Used after the device's opponent disagreed with ours. */
export function serverOpponent(): Opponent {
  return {
    ready: Promise.resolve(),
    async reply(_fen, moves) {
      const r = await api.reply(moves);
      // Only 'busy' is worth retrying; illegal/over can never succeed, so core ends the try (fatal).
      if (!r.ok) throw Object.assign(new Error(`Server opponent: ${r.reason}`), { fatal: r.reason !== 'busy' });
      return r.move;
    },
    dispose: () => {},
  };
}
