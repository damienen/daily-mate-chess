// Offline pipeline: Lichess puzzle DB -> verified pool -> src/server/puzzles.ts (+ data/solutions.json).
// Usage: node tools/puzzles/build-pool.mjs   (from daily-chess/)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { createZstdDecompress } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { Chess } from 'chess.js';
import fs from 'node:fs';

// The stockfish js looks for bin/stockfish.wasm under Node 26; point it at the real file.
const fix = (p) => (typeof p === 'string' && p.endsWith('stockfish.wasm') ? p.replace('stockfish.wasm', 'stockfish-19-lite-single.wasm') : p);
for (const k of ['readFile', 'readFileSync']) {
  const orig = fs[k];
  fs[k] = (p, ...a) => orig(fix(p), ...a);
}

const require = createRequire(import.meta.url);
const OPPONENT_DEPTH = 12; // keep in sync with src/shared/constants.ts
const SOLVER_DEPTH = 18;
const CANDIDATES = 60;
const KEEPERS = 10;
const DATA = fileURLToPath(new URL('./data/', import.meta.url));
const CSV = DATA + 'lichess_db_puzzle.csv.zst';
const OUT = fileURLToPath(new URL('../../src/server/puzzles.ts', import.meta.url));

// weekday 0=Mon..6=Sun
const BANDS = [
  { par: [3, 3], rating: [0, 1299] },
  { par: [3, 3], rating: [1300, 1599] },
  { par: [4, 4], rating: [1400, 1699] },
  { par: [4, 4], rating: [1700, 1999] },
  { par: [5, 7], rating: [1700, 1999] },
  { par: [5, 7], rating: [2000, 2299] },
  { par: [5, 7], rating: [2300, 9999] },
];
const bandOf = (par, rating) =>
  BANDS.findIndex((b) => par >= b.par[0] && par <= b.par[1] && rating >= b.rating[0] && rating <= b.rating[1]);

// ---- engine ----
function makeEngine() {
  // the module is a singleton factory; clear the cache so each engine is independent
  delete require.cache[require.resolve('stockfish/bin/stockfish-19-lite-single.js')];
  const sf = require('stockfish/bin/stockfish-19-lite-single.js')();
  let resolve = null;
  sf.listener = (line) => {
    if (resolve && typeof line === 'string' && line.startsWith('bestmove')) {
      const r = resolve;
      resolve = null;
      r(line.split(' ')[1]);
    }
  };
  return {
    async init() {
      await new Promise((r) => {
        const old = sf.listener;
        sf.listener = (l) => (l === 'uciok' ? ((sf.listener = old), r()) : 0);
        sf.processCommand('uci');
      });
    },
    best(cmds) {
      return new Promise((r) => {
        resolve = r;
        for (const c of cmds) sf.processCommand(c);
      });
    },
    quit: () => sf.terminate?.(),
  };
}
// must equal src/shared/constants.ts engineCommands (checked by src/shared/pipeline-sync.test.ts)
const engineCommands = (fen) => ['ucinewgame', `position fen ${fen}`, `go depth ${OPPONENT_DEPTH}`];

const uciMove = (c, uci) => c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });

async function solve(solver, opp, fen, par) {
  const c = new Chess(fen);
  const line = [];
  for (let n = 1; n <= par + 2; n++) {
    const m = await solver.best(['ucinewgame', `position fen ${c.fen()}`, `go depth ${SOLVER_DEPTH}`]);
    if (!m || m === '(none)' || !uciMove(c, m)) return null;
    line.push(m);
    if (c.isCheckmate()) return line;
    if (c.isGameOver()) return null;
    const r = await opp.best(engineCommands(c.fen()));
    if (!r || r === '(none)' || !uciMove(c, r)) return null;
    line.push(r);
  }
  return null;
}

// ---- pass 1: scan ----
if (!existsSync(CSV)) {
  mkdirSync(DATA, { recursive: true });
  execFileSync('curl', ['-L', '-o', CSV, 'https://database.lichess.org/lichess_db_puzzle.csv.zst'], { stdio: 'inherit' });
}
const pools = BANDS.map(() => []);
const rl = createInterface({ input: createReadStream(CSV).pipe(createZstdDecompress()) });
let first = true;
for await (const line of rl) {
  if (first) { first = false; continue; }
  const [id, fen, moves, rating, rd, pop, plays, themes, gameUrl] = line.split(',');
  if (!/mateIn[345]/.test(themes) || +pop < 90 || +plays < 1000 || +rd > 90) continue;
  const mv = moves.split(' ');
  const par = Math.floor(mv.length / 2);
  if (par > 7) continue;
  const b = bandOf(par, +rating);
  if (b < 0) continue;
  const c = new Chess(fen);
  if (!uciMove(c, mv[0])) continue;
  pools[b].push({ id, fen: c.fen(), side: c.turn(), par, rating: +rating, gameUrl });
}
console.log('eligible per band:', pools.map((p) => p.length).join(' '));

// spread across the file: evenly spaced picks
const pick = (arr, n) => (arr.length <= n ? arr : Array.from({ length: n }, (_, i) => arr[Math.floor((i * arr.length) / n)]));

// ---- pass 2: verify ----
const solver = makeEngine(), opp = makeEngine();
await solver.init();
await opp.init();
const solutions = {};
const keepers = [];
const stats = [];
const t0 = Date.now();
for (let b = 0; b < BANDS.length; b++) {
  // verify in stride order so the first keepers are spread over the whole file
  const all = pick(pools[b], CANDIDATES);
  const cands = all.map((p, i) => [i % 6, i, p]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map((x) => x[2]);
  const got = [];
  let tried = 0;
  for (const p of cands) {
    if (got.length >= KEEPERS) break;
    tried++;
    const line = await solve(solver, opp, p.fen, p.par);
    if (line) { got.push(p); solutions[p.id] = line; }
    console.log(`band ${b} ${p.id} par ${p.par} r${p.rating}: ${line ? 'ok' : 'fail'} (${got.length}/${KEEPERS}, ${tried}/${cands.length}, ${Math.round((Date.now() - t0) / 1000)}s)`);
  }
  if (got.length < KEEPERS) console.warn(`WARNING band ${b} only ${got.length} keepers`);
  stats.push({ b, eligible: pools[b].length, tried, kept: got.length });
  keepers.push(got);
}
solver.quit();
opp.quit();
console.log('pass rates:', stats.map((s) => `${s.b}: ${s.kept}/${s.tried}`).join(', '));

// ---- output ----
if (keepers.some((k) => k.length < KEEPERS)) {
  console.error(`ERROR: every weekday band needs ${KEEPERS} verified puzzles; got ${keepers.map((k) => k.length).join(' ')}. Not writing the pool.`);
  process.exit(1);
}
const pool = Array.from({ length: 70 }, (_, i) => keepers[i % 7][Math.floor(i / 7)]);
const body = pool
  .map((p) => `  { id: '${p.id}', fen: '${p.fen}', side: '${p.side}', par: ${p.par}, rating: ${p.rating}, gameUrl: '${p.gameUrl}' },`)
  .join('\n');
writeFileSync(
  OUT,
  `import type { Puzzle } from '../shared/types';

// GENERATED by tools/puzzles/build-pool.mjs (Lichess puzzle database, CC0). Do not edit.
// POOL[i] = weekday band (i % 7, 0=Mon) entry (i / 7); every entry is engine-verified forced mate.
// The pool is frozen once the game has live posts: append new entries at the end only; never reorder or regenerate.
export const POOL: Puzzle[] = [
${body}
];

export function puzzleFor(n: number): Puzzle {
  return POOL[n % POOL.length]!;
}
`,
);
writeFileSync(DATA + 'solutions.json', JSON.stringify(solutions, null, 1));
console.log(`wrote ${pool.length} puzzles in ${Math.round((Date.now() - t0) / 1000)}s`);
