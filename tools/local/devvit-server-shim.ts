/* eslint-disable @typescript-eslint/no-unused-vars -- stand-ins keep the real signatures */
// In-memory stand-in for `@devvit/web/server`, used only by the local harness (see README.md).
// State is module-level: it lives as long as the dev server process.
import { puzzleNumber } from '../../src/shared/daily';
import { puzzleFor } from '../../src/server/puzzles';

type Zset = Map<string, number>;
const strings = new Map<string, { v: string; exp?: number }>();
const hashes = new Map<string, Map<string, string>>();
const zsets = new Map<string, Zset>();

// Every write bumps the key's version; watch() snapshots versions and exec() aborts if any moved.
const versions = new Map<string, number>();
const bump = (k: string) => versions.set(k, (versions.get(k) ?? 0) + 1);

// Expiry is only ever set on string keys (via set), so every string read goes through here.
const str = (k: string) => {
  const e = strings.get(k);
  if (e?.exp !== undefined && e.exp <= Date.now()) {
    strings.delete(k);
    bump(k);
    return undefined;
  }
  return e;
};
const hash = (k: string) => hashes.get(k) ?? hashes.set(k, new Map()).get(k)!;
const zset = (k: string) => zsets.get(k) ?? zsets.set(k, new Map()).get(k)!;
const sorted = (k: string) => [...(zsets.get(k) ?? [])].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));

// Synchronous command core: transactions run these back to back with no awaits (atomic).
const ops = {
  get: (k: string) => str(k)?.v,
  set(k: string, v: string, o?: { nx?: boolean; expiration?: Date }) {
    if (o?.nx && str(k)) return '';
    strings.set(k, { v, ...(o?.expiration ? { exp: o.expiration.getTime() } : {}) });
    bump(k);
    return 'OK';
  },
  del(...keys: string[]) {
    for (const k of keys) {
      [strings, hashes, zsets].forEach((m) => m.delete(k));
      bump(k);
    }
  },
  incrBy(k: string, n: number) {
    const v = Number(str(k)?.v ?? 0) + n;
    strings.set(k, { v: String(v) });
    bump(k);
    return v;
  },
  hGet: (k: string, f: string) => hashes.get(k)?.get(f),
  hSet(k: string, fv: Record<string, string>) {
    const h = hash(k);
    let added = 0;
    for (const [f, v] of Object.entries(fv)) {
      if (!h.has(f)) added++;
      h.set(f, v);
    }
    bump(k);
    return added;
  },
  hSetNX(k: string, f: string, v: string) {
    const h = hash(k);
    if (h.has(f)) return 0;
    h.set(f, v);
    bump(k);
    return 1;
  },
  hGetAll: (k: string) => Object.fromEntries(hashes.get(k) ?? []),
  hDel(k: string, fields: string[]) {
    const h = hash(k);
    const n = fields.filter((f) => h.delete(f)).length;
    bump(k);
    return n;
  },
  hIncrBy(k: string, f: string, n: number) {
    const h = hash(k);
    const v = Number(h.get(f) ?? 0) + n;
    h.set(f, String(v));
    bump(k);
    return v;
  },
  zAdd(k: string, ...ms: { member: string; score: number }[]) {
    const z = zset(k);
    let added = 0;
    for (const m of ms) {
      if (!z.has(m.member)) added++;
      z.set(m.member, m.score);
    }
    bump(k);
    return added;
  },
  // Only ascending `by: 'rank'` is implemented; anything else fails loudly.
  zRange(k: string, start: number, stop: number, o?: Record<string, unknown>) {
    const extra = Object.entries(o ?? {}).filter(([key, v]) => !(key === 'by' && v === 'rank'));
    if (extra.length) throw new Error(`local redis shim: zRange option(s) not implemented: ${extra.map(([key]) => key).join(', ')}`);
    const all = sorted(k);
    return all.slice(start, stop < 0 ? all.length + stop + 1 : stop + 1).map(([member, score]) => ({ member, score }));
  },
  zRank(k: string, m: string) {
    const i = sorted(k).findIndex(([x]) => x === m);
    return i < 0 ? undefined : i;
  },
  zScore: (k: string, m: string) => zsets.get(k)?.get(m),
  zCard: (k: string) => zsets.get(k)?.size ?? 0,
};
type Ops = typeof ops;
type Name = keyof Ops;
type AsyncOps = { [N in Name]: (...a: Parameters<Ops[N]>) => Promise<Awaited<ReturnType<Ops[N]>>> };
const names = Object.keys(ops) as Name[];
const call = (n: Name, a: unknown[]) => (ops[n] as (...x: unknown[]) => unknown)(...a);

const commands = Object.fromEntries(names.map((n) => [n, async (...a: unknown[]) => call(n, a)])) as unknown as AsyncOps;

type Txn = AsyncOps & { multi(): Promise<void>; unwatch(): Promise<void>; discard(): Promise<void>; exec(): Promise<unknown[] | null> };

export const redis = {
  ...commands,
  async watch(...keys: string[]): Promise<Txn> {
    const seen = new Map(keys.map((k) => [k, versions.get(k) ?? 0]));
    let queue: [Name, unknown[]][] = [];
    const txn = {
      async multi() {},
      async unwatch() {
        seen.clear();
      },
      async discard() {
        queue = [];
        seen.clear();
      },
      // null = aborted by a concurrent write to a watched key (what Devvit Redis returns).
      async exec() {
        for (const [k, v] of seen) if ((versions.get(k) ?? 0) !== v) return null;
        const out = queue.map(([n, a]) => call(n, a));
        queue = [];
        return out;
      },
    } as Record<string, unknown>;
    for (const n of names) {
      txn[n] = async (...a: unknown[]) => {
        queue.push([n, a]);
        return txn;
      };
    }
    return txn as Txn;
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
    return { id: 't1_local', authorName: 'local_player', distinguish: async (_sticky?: boolean) => {}, edit: async (_o: { text: string }) => {} };
  },
  async subscribeToCurrentSubreddit() {
    console.log('[local] subscribeToCurrentSubreddit');
  },
  async setUserFlair(o: { username: string; text: string }) {
    console.log('[local] setUserFlair', o.username, o.text);
  },
};

export function createServer(): never {
  throw new Error('createServer is not available in the local harness');
}
export const getServerPort = () => 5173;
