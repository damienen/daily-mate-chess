import type { ActionResponse, InitResponse, ReplyResponse, ResultsResponse, TryResponse, WinResponse } from '../shared/types';

async function call<T>(path: string, body?: unknown): Promise<T> {
  // The server gives up at 30 s; a request that hangs past that must fail here, or the game waits forever.
  const res = await fetch(`/api/${path}`, {
    signal: AbortSignal.timeout(35_000),
    ...(body !== undefined && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (!res.ok) throw new Error(`/api/${path} answered ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  init: () => call<InitResponse>('init'),
  tryStart: () => call<TryResponse>('try', {}),
  win: (moves: string[], tries: number) => call<WinResponse>('win', { moves, tries }),
  reply: (moves: string[]) => call<ReplyResponse>('reply', { moves }),
  results: () => call<ResultsResponse>('results'),
  comment: () => call<ActionResponse>('comment', {}),
  subscribe: () => call<ActionResponse>('subscribe', {}),
};
