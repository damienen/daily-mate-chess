// SPIKE (throwaway): can Stockfish run inside Devvit's serverless server?
import fs from 'node:fs';
import { WASM_B64 } from './sfwasm';
// @ts-ignore -- no types; CJS engine factory
import initEngine from 'stockfish/bin/stockfish-19-lite-single.js';

// The engine reads "<bundle>.wasm" from disk; hand it the embedded copy instead.
const realRead = fs.readFileSync;
// @ts-ignore
fs.readFileSync = (p: unknown, ...rest: unknown[]) =>
  String(p).endsWith('.wasm')
    ? Buffer.from(WASM_B64, 'base64')
    : // @ts-ignore
      realRead(p, ...rest);

export function bestMove(fen: string, depth: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout 20s')), 20000);
    const engine = initEngine();
    engine.listener = (line: string) => {
      const m = /^bestmove (\S+)/.exec(line);
      if (m) {
        clearTimeout(timer);
        engine.terminate();
        resolve(m[1]!);
      }
    };
    engine.processCommand(`position fen ${fen}`);
    engine.processCommand(`go depth ${depth}`);
  });
}
