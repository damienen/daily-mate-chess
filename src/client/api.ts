import type { ActionResponse, InitResponse, ReplyResponse, ResultsResponse, TryResponse, WinResponse } from '../shared/types';

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(
    `/api/${path}`,
    body === undefined
      ? undefined
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) },
  );
  if (!res.ok) throw new Error(`/api/${path} answered ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  init: () => call<InitResponse>('init'),
  tryStart: () => call<TryResponse>('try', {}),
  win: (moves: string[]) => call<WinResponse>('win', { moves }),
  reply: (moves: string[]) => call<ReplyResponse>('reply', { moves }),
  results: () => call<ResultsResponse>('results'),
  comment: () => call<ActionResponse>('comment', {}),
  subscribe: () => call<ActionResponse>('subscribe', {}),
};
