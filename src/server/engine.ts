import fs from 'node:fs';
import initEngine from 'stockfish/bin/stockfish-19-lite-single.js';
import { ENGINE_TIMEOUT_MS, engineCommands } from '../shared/constants';
import { BusyError } from './verify';
import { WASM_B64 } from './sfwasm';

// The server bundle has no wasm file on disk: serve the embedded copy for any *.wasm read.
// Safe here: the server process loads no other .wasm file, so every such read is Stockfish's.
function patchFs(): void {
  const real = fs.readFileSync;
  (fs as { readFileSync: unknown }).readFileSync = (path: unknown, ...rest: unknown[]) =>
    typeof path === 'string' && path.endsWith('.wasm')
      ? Buffer.from(WASM_B64, 'base64')
      : (real as (...a: unknown[]) => unknown)(path, ...rest);
}

export type EngineLike = { listener: ((line: string) => void) | null; processCommand(cmd: string): void };

// ponytail: one Stockfish per process. A second initEngine() in the same process returns stale
// answers (shares state with the first) and re-init after terminate() is broken too, so the
// instance is a module singleton, never terminated.
let sf: EngineLike | null = null;
const realEngine = (): EngineLike => {
  if (!sf) {
    patchFs();
    sf = initEngine() as unknown as EngineLike;
  }
  return sf;
};

/**
 * One search at a time over `init()`'s engine; `init` is injectable for the protocol tests only.
 * Each search starts with `isready` and sends `go` only after `readyok`. A search stopped by the timeout
 * still owes its `bestmove`, and the engine may answer `readyok` before sending it: every owed one is
 * swallowed first, so a late answer can never be attributed to the next search (and cached for its position).
 */
export function createSearcher(init: () => EngineLike) {
  let q: Promise<unknown> = Promise.resolve();
  let owed = 0;
  const idle = (line: string) => {
    if (owed > 0 && line.startsWith('bestmove')) owed--;
  };

  const run = (e: EngineLike, fen: string, deadlineMs?: number) =>
    new Promise<string>((resolve, reject) => {
      // Time spent queued behind other searches counts against the caller's budget.
      const left = deadlineMs === undefined ? ENGINE_TIMEOUT_MS : Math.min(ENGINE_TIMEOUT_MS, deadlineMs - Date.now());
      if (left <= 0) return reject(new BusyError('over budget in queue'));
      let ready = false;
      let going = false;
      let settled = false;
      const timer = setTimeout(() => {
        settled = true;
        e.listener = idle;
        if (going) {
          owed++;
          e.processCommand('stop');
        }
        reject(new BusyError('engine timeout'));
      }, left);
      // Not re-entrantly: calling into the wasm from inside its own output callback aborts it.
      const go = () =>
        queueMicrotask(() => {
          if (settled || going) return;
          going = true;
          for (const c of engineCommands(fen)) e.processCommand(c);
        });
      e.listener = (line: string) => {
        const m = /^bestmove (\S+)/.exec(line);
        if (m && owed > 0) {
          owed--;
          if (ready && owed === 0) go();
          return;
        }
        if (!ready) {
          if (line.trim() !== 'readyok') return;
          ready = true;
          if (owed === 0) go();
          return;
        }
        if (!m || !going) return;
        settled = true;
        clearTimeout(timer);
        e.listener = idle;
        resolve(m[1]!);
      };
      e.processCommand('isready');
    });

  return (fen: string, deadlineMs?: number): Promise<string> => {
    const p = q.then(() => run(init(), fen, deadlineMs));
    q = p.catch(() => {});
    if (deadlineMs === undefined) return p;
    // A search still queued at its deadline fails then, not when it reaches the front of the queue.
    let timer: ReturnType<typeof setTimeout>;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new BusyError('over budget in queue')), Math.max(0, deadlineMs - Date.now()));
    });
    const clear = () => clearTimeout(timer);
    p.then(clear, clear);
    return Promise.race([p, late]);
  };
}

export const bestMove = createSearcher(realEngine);
