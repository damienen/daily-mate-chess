// Local harness: real client + real server routes in a normal browser. See README.md.
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { getRequestListener } from '@hono/node-server';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EPOCH_MS } from '../../src/shared/constants';
import { puzzleNumber } from '../../src/shared/daily';
import { localPostData } from './devvit-server-shim';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const shim = (f: string) => path.join(here, f);

// Deterministic fake players for LOCAL_SEED=1, written through the real store functions.
async function seed(server: ViteDevServer) {
  const store = (await server.ssrLoadModule(path.join(root, 'src/server/store.ts'))) as typeof import('../../src/server/store');
  const { n, par } = localPostData();
  const today = puzzleNumber(Date.now());
  let s = 12345;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  const names = ['rook_hermit', 'zugzwang_zed', 'knightmare', 'pawnstar', 'en_passant_pat', 'gambit_gus', 'fianchetto', 'mate_in_two', 'castle_kid', 'blunderbuss'];
  for (let i = 0; i < 40; i++) {
    const userId = `t2_fake${i}`;
    const username = `${names[i % names.length]}${i >= names.length ? i : ''}`;
    const tries = rnd() < 0.3 ? 1 : 1 + Math.min(8, Math.floor(-Math.log(1 - rnd()) * 2));
    for (let t = 0; t < tries; t++) await store.recordTry(n, userId);
    await store.recordWin({ n, today, userId, username, moves: par + Math.floor(rnd() * 5), nowMs: EPOCH_MS + today * 86400000 + rnd() * 86399000 });
  }
  if (process.env.LOCAL_SOLVED === '1') {
    for (let t = 0; t < 3; t++) await store.recordTry(n, 't2_local');
    await store.recordWin({ n, today, userId: 't2_local', username: 'local_player', moves: par + 1, nowMs: Date.now() });
  }
  console.log(`[local] seeded 40 fake players for puzzle #${n}${process.env.LOCAL_SOLVED === '1' ? ' and a 3-try win for local_player' : ''}`);
}

const serverRoutes = (): Plugin => ({
  name: 'local-server-routes',
  // Post data is computed per page load and read by the client shim.
  transformIndexHtml: () => [
    { tag: 'script', children: `window.__LOCAL_POST_DATA__=${JSON.stringify(localPostData())}`, injectTo: 'head-prepend' },
  ],
  configureServer(server) {
    let seeded: Promise<void> | undefined;
    server.middlewares.use(async (req, res, next) => {
      if (!/^\/(api|internal)\//.test(req.url ?? '')) return next();
      try {
        if (process.env.LOCAL_SEED === '1') {
          // A failed seed is not cached: the next request retries it.
          seeded ??= seed(server).catch((e) => {
            seeded = undefined;
            throw e;
          });
          await seeded;
        }
        const { app } = (await server.ssrLoadModule(path.join(root, 'src/server/app.ts'))) as typeof import('../../src/server/app');
        await getRequestListener(app.fetch)(req, res);
      } catch (e) {
        server.ssrFixStacktrace(e as Error);
        console.error(e);
        res.statusCode = 500;
        res.end(String(e));
      }
    });
  },
});

export default defineConfig({
  root: path.join(root, 'src/client'),
  publicDir: path.join(root, 'public'),
  plugins: [react(), tailwind(), serverRoutes()],
  resolve: {
    alias: {
      '@devvit/web/client': shim('devvit-client-shim.ts'),
      '@devvit/web/server': shim('devvit-server-shim.ts'),
      '@devvit/analytics/client/reddit': shim('analytics-client-shim.ts'),
      '@devvit/analytics/server/reddit': shim('analytics-server-shim.ts'),
    },
  },
  server: { port: 5173, strictPort: true, fs: { allow: [root] } },
});
