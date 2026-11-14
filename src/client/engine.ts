import { engineCommands } from '../shared/uci';
import { api } from './api';

/** Something that answers the player's move. Replies are a pure function of the position. */
export type Opponent = { readonly ready: Promise<void>; reply(fen: string, moves: string[]): Promise<string>; dispose(): void };

const TIMEOUT_MS = 20_000;

/** Stockfish in a Web Worker on the device. Searches run one at a time; `moves` is not needed. */
export function localOpponent(): Opponent {
  const worker = new Worker('/stockfish-19-lite-single.js');
  let waiting: { prefix: string; resolve: (line: string) => void; reject: (e: Error) => void } | null = null;
  let broken: Error | null = null;

  worker.onmessage = (e: MessageEvent) => {
    const line = String(e.data);
    if (waiting && line.startsWith(waiting.prefix)) {
      const w = waiting;
      waiting = null;
      w.resolve(line);
    }
  };
  worker.onerror = (e) => {
    broken = new Error(`Engine failed: ${e.message}`);
    waiting?.reject(broken);
    waiting = null;
  };

  const send = (commands: string[], prefix: string) =>
    new Promise<string>((resolve, reject) => {
      if (broken) return reject(broken);
      const timer = setTimeout(() => {
        waiting = null;
        reject(new Error('Engine timed out'));
      }, TIMEOUT_MS);
      waiting = {
        prefix,
        resolve: (l) => (clearTimeout(timer), resolve(l)),
        reject: (err) => (clearTimeout(timer), reject(err)),
      };
      for (const c of commands) worker.postMessage(c);
    });

  const ready = send(['uci', 'isready'], 'readyok').then(() => undefined);
  ready.catch(() => {}); // surfaced through reply()
  let queue: Promise<unknown> = ready;

  return {
    ready,
    reply(fen) {
      const next = queue.then(async () => {
        const best = (await send(engineCommands(fen), 'bestmove')).split(' ')[1];
        if (!best || best === '(none)') throw new Error('Engine found no move');
        return best;
      });
      queue = next.catch(() => {});
      return next;
    },
    dispose: () => worker.terminate(),
  };
}

/** The same engine on the server (cached). Used after the device's opponent disagreed with ours. */
export function serverOpponent(): Opponent {
  return {
    ready: Promise.resolve(),
    async reply(_fen, moves) {
      const r = await api.reply(moves);
      if (!r.ok) throw new Error(`Server opponent: ${r.reason}`);
      return r.move;
    },
    dispose: () => {},
  };
}
