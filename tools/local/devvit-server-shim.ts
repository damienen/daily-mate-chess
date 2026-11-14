/* eslint-disable @typescript-eslint/no-unused-vars -- stand-ins keep the real signatures */
// In-memory stand-in for `@devvit/web/server`, used only by the local harness (see README.md).
// State is module-level: it lives as long as the dev server process.
import { puzzleNumber } from '../../src/shared/daily';
import { puzzleFor } from '../../src/server/puzzles';

type Hash = Map<string, string>;
const strings = new Map<string, { v: string; exp?: number }>();
const hashes = new Map<string, Hash>();
const zsets = new Map<string, Map<string, number>>();

const hash = (k: string) => hashes.get(k) ?? hashes.set(k, new Map()).get(k)!;
const zset = (k: string) => zsets.get(k) ?? zsets.set(k, new Map()).get(k)!;
const sorted = (k: string) => [...(zsets.get(k) ?? [])].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));

const commands = {
  async get(k: string) {
    const e = strings.get(k);
    if (e?.exp !== undefined && e.exp <= Date.now()) strings.delete(k);
    return strings.get(k)?.v;
  },
  async set(k: string, v: string, o?: { nx?: boolean; expiration?: Date }) {
    if (o?.nx && (await this.get(k)) !== undefined) return '';
    strings.set(k, { v, ...(o?.expiration ? { exp: o.expiration.getTime() } : {}) });
    return 'OK';
  },
  async del(...keys: string[]) {
    for (const k of keys) [strings, hashes, zsets].forEach((m) => m.delete(k));
  },
  async incrBy(k: string, n: number) {
    const v = Number((await this.get(k)) ?? 0) + n;
    strings.set(k, { v: String(v) });
    return v;
  },
  async hGet(k: string, f: string) {
    return hashes.get(k)?.get(f);
  },
  async hSet(k: string, fv: Record<string, string>) {
    const h = hash(k);
    let added = 0;
    for (const [f, v] of Object.entries(fv)) {
      if (!h.has(f)) added++;
      h.set(f, v);
    }
    return added;
  },
  async hSetNX(k: string, f: string, v: string) {
    const h = hash(k);
    if (h.has(f)) return 0;
    h.set(f, v);
    return 1;
  },
  async hGetAll(k: string) {
    return Object.fromEntries(hashes.get(k) ?? []);
  },
  async hIncrBy(k: string, f: string, n: number) {
    const h = hash(k);
    const v = Number(h.get(f) ?? 0) + n;
    h.set(f, String(v));
    return v;
  },
  async zAdd(k: string, ...ms: { member: string; score: number }[]) {
    const z = zset(k);
    let added = 0;
    for (const m of ms) {
      if (!z.has(m.member)) added++;
      z.set(m.member, m.score);
    }
    return added;
  },
  // Only `by: 'rank'`, ascending (what the server uses).
  async zRange(k: string, start: number, stop: number, _o?: { by: 'rank' }) {
    const all = sorted(k);
    return all.slice(start, stop < 0 ? all.length + stop + 1 : stop + 1).map(([member, score]) => ({ member, score }));
  },
  async zRank(k: string, m: string) {
    const i = sorted(k).findIndex(([x]) => x === m);
    return i < 0 ? undefined : i;
  },
  async zScore(k: string, m: string) {
    return zsets.get(k)?.get(m);
  },
  async zCard(k: string) {
    return zsets.get(k)?.size ?? 0;
  },
};

// watch/multi/exec: the process is single-threaded between awaits, so a watched key never changes
// under us; commands queue after multi() and run in order on exec().
type Fn = (...a: never[]) => Promise<unknown>;
const run = (name: string, args: unknown[]) => (commands as unknown as Record<string, Fn>)[name]!(...(args as never[]));

export const redis = {
  ...commands,
  async watch(..._keys: string[]) {
    const queue: [string, unknown[]][] = [];
    const txn: Record<string, unknown> = {
      async multi() {},
      async unwatch() {},
      async exec() {
        const out: unknown[] = [];
        for (const [name, args] of queue) out.push(await run(name, args));
        return out;
      },
    };
    for (const name of Object.keys(commands)) {
      txn[name] = async (...args: unknown[]) => {
        queue.push([name, args]);
        return txn;
      };
    }
    return txn as { multi(): Promise<void>; unwatch(): Promise<void>; exec(): Promise<unknown[]>; hIncrBy(k: string, f: string, n: number): Promise<unknown> };
  },
};

// Puzzle served as the post's puzzle: LOCAL_PUZZLE=<n> or today's.
export function localPostData() {
  const env = Number(process.env.LOCAL_PUZZLE);
  const n = process.env.LOCAL_PUZZLE && Number.isInteger(env) && env >= 0 ? env : puzzleNumber(Date.now());
  const p = puzzleFor(n);
  return { n, fen: p.fen, side: p.side, par: p.par };
}

// Getters so env flags are read per request.
export const context = {
  get userId(): string | undefined {
    return process.env.LOCAL_LOGGED_OUT === '1' ? undefined : 't2_local';
  },
  postId: 't3_local',
  subredditName: 'local',
  get postData() {
    return localPostData();
  },
};

export const reddit = {
  async getCurrentUsername(): Promise<string | undefined> {
    return process.env.LOCAL_LOGGED_OUT === '1' ? undefined : 'local_player';
  },
  async submitCustomPost(o: { title: string }) {
    console.log('[local] submitCustomPost', o.title);
    return { id: 't3_local' };
  },
  async submitComment(o: { text: string }) {
    console.log('[local] submitComment', o.text);
    return { distinguish: async (_sticky?: boolean) => {} };
  },
};

export function createServer(): never {
  throw new Error('createServer is not available in the local harness');
}
export const getServerPort = () => 5173;
