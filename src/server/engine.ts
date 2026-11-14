import fs from 'node:fs';
import initEngine from 'stockfish/bin/stockfish-19-lite-single.js';
import { ENGINE_TIMEOUT_MS } from '../shared/constants';
import { engineCommands } from '../shared/uci';
import { BusyError } from './errors';
import { WASM_B64 } from './sfwasm';

export type Engine = { bestMove(fen: string, deadlineMs?: number): Promise<string>; close(): void };

// The server bundle has no wasm file on disk: serve the embedded copy for any *.wasm read.
// Safe here: the server process loads no other .wasm file, so every such read is Stockfish's.
let patched = false;
function patchFs(): void {
  if (patched) return;
  patched = true;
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
 * One search at a time. Each search starts with `isready` and ignores every line until `readyok`:
 * the engine only answers that after a previously stopped search has emitted its `bestmove`, so a
 * late answer can never be attributed to the next search. The 8 s timeout covers the sync too.
 */
function run(e: EngineLike, fen: string, deadlineMs?: number): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    // Time spent queued behind other searches counts against the caller's budget.
    const left = deadlineMs === undefined ? ENGINE_TIMEOUT_MS : Math.min(ENGINE_TIMEOUT_MS, deadlineMs - Date.now());
    if (left <= 0) return reject(new BusyError('over budget in queue'));
    let ready = false;
    let settled = false;
    const timer = setTimeout(() => {
      settled = true;
      e.listener = () => {};
      e.processCommand('stop');
      reject(new BusyError('engine timeout'));
    }, left);
    e.listener = (line: string) => {
      if (!ready) {
        if (line.trim() === 'readyok') {
          ready = true;
          // Not re-entrantly: calling into the wasm from inside its own output callback aborts it.
          queueMicrotask(() => {
            if (!settled) for (const c of engineCommands(fen)) e.processCommand(c);
          });
        }
        return;
      }
      const m = /^bestmove (\S+)/.exec(line);
      if (!m) return;
      settled = true;
      clearTimeout(timer);
      e.listener = () => {};
      resolve(m[1]!);
    };
    e.processCommand('isready');
  });
}

const shared = { p: Promise.resolve() as Promise<unknown> }; // all handles share the one engine

/** `init` is injectable for tests only; production uses the shared Stockfish instance. */
export function createEngine(init: () => EngineLike = realEngine): Engine {
  const q = init === realEngine ? shared : { p: Promise.resolve() as Promise<unknown> };
  return {
    bestMove(fen, deadlineMs) {
      const p = q.p.then(() => run(init(), fen, deadlineMs));
      q.p = p.catch(() => {});
      return p;
    },
    close() {}, // the shared instance lives for the process
  };
}
