# Local harness

Devvit has no local dev mode, so this runs the real client and the real server routes (`src/server/app.ts`)
in an ordinary browser. The Devvit SDK modules are aliased to small stand-ins in this folder:

| Import | Stand-in |
| --- | --- |
| `@devvit/web/server` | `devvit-server-shim.ts` (in-memory `redis`, `context`, `reddit` stubs) |
| `@devvit/web/client` | `devvit-client-shim.ts` (`requestExpandedMode` navigates to `/<entry>.html`) |
| `@devvit/analytics/client/reddit` | `analytics-client-shim.ts` (console log, fake receipts) |
| `@devvit/analytics/server/reddit` | `analytics-server-shim.ts` (console log, fake receipts) |

## Use

```sh
npm run prepare:engine   # once: copies Stockfish to public/, generates src/server/sfwasm.ts
npm run local            # http://localhost:5173/splash.html and /game.html
```

`/api/*` and `/internal/*` are served by the real Hono app, loaded through Vite SSR (server edits reload on the next request).

## Switches (environment variables, read by the server shim)

| Variable | Effect |
| --- | --- |
| `LOCAL_LOGGED_OUT=1` | no `userId`, `getCurrentUsername` returns `undefined` |
| `LOCAL_SEED=1` | before the first API request, fills the served puzzle with 40 fake players through the real `store.ts` functions, so stats and the leaderboard look populated |
| `LOCAL_SOLVED=1` | with `LOCAL_SEED=1`, also records a 3-try win for `local_player`, so the splash and the game open on the result card |
| `LOCAL_PUZZLE=<n>` | serve puzzle `n` (0-based) as the post's puzzle instead of today's; exercises archive posts |

PowerShell: `$env:LOCAL_SEED=1; npm run local`. Bash: `LOCAL_SEED=1 npm run local`.

## State and reset

Redis is in memory for the life of the dev server process. Reloading the page keeps tries, wins and streak.
To reset, stop and restart `npm run local`.

## Limits

- One fixed user (`t2_local`, `local_player`); to see another player's view, restart or use `LOCAL_LOGGED_OUT=1`.
- The shim implements only the Redis/Reddit calls the server uses today. A new call fails loudly (`... is not a function`): add it to `devvit-server-shim.ts`.
- `watch`/`multi`/`exec` are real: every write bumps a per-key version, `exec` returns `null` (abort) if a watched key changed, otherwise runs the queue synchronously. `zRange` throws on any option other than `by: 'rank'`.
- Key expiry is applied on every string read (only `set` creates expiring keys).
- The post data is injected into each page load; env switches are fixed at process start.
- Harness files are type-checked via `tools/local/tsconfig.json` (referenced from the root `tsconfig.json`).
- Vite prints a `configLoader: 'native'` warning about extensionless imports; set `VITE_CONFIG_NATIVE_IGNORE_WARNING=true` to hide it.
- Not a substitute for a Reddit playtest: webview sizing, inline vs expanded mode and real telemetry only exist there.
