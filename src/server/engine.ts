import fs from 'node:fs';
import initEngine from 'stockfish/bin/stockfish-19-lite-single.js';
import { ENGINE_TIMEOUT_MS } from '../shared/constants';
import { engineCommands } from '../shared/uci';
import { BusyError } from './errors';
import { WASM_B64 } from './sfwasm';

export type Engine = { bestMove(fen: string): Promise<string>; close(): void };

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

// ponytail: one Stockfish per process. A second initEngine() in the same process returns stale
// answers (shares state with the first) and re-init after terminate() is broken too, so the
// instance is a module singleton, never terminated.
let sf: ReturnType<typeof initEngine> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let stale = false; // a timed-out search will still emit a bestmove; drop it

function run(fen: string): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    if (!sf) {
      patchFs();
      sf = initEngine();
    }
    const e = sf;
    stale = false; // a stop that never yielded a bestmove must not swallow this search's answer
    const timer = setTimeout(() => {
      e.processCommand('stop');
      stale = true;
      reject(new BusyError('engine timeout'));
    }, ENGINE_TIMEOUT_MS);
    e.listener = (line: string) => {
      const m = /^bestmove (\S+)/.exec(line);
      if (!m) return;
      if (stale) {
        stale = false;
        return;
      }
      clearTimeout(timer);
      e.listener = () => {};
      resolve(m[1]!);
    };
    for (const c of engineCommands(fen)) e.processCommand(c);
  });
}

export function createEngine(): Engine {
  return {
    bestMove(fen) {
      const p = queue.then(() => run(fen));
      queue = p.catch(() => {});
      return p;
    },
    close() {}, // the shared instance lives for the process
  };
}
