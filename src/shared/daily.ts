import { EPOCH_MS } from './constants';
import type { Side, Streak } from './types';

export const DAY = 86400000;
export const sideName = (s: Side) => (s === 'w' ? 'White' : 'Black');

export function puzzleNumber(nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - EPOCH_MS) / DAY));
}
export function puzzleDate(n: number): Date {
  return new Date(EPOCH_MS + n * DAY);
}
export function msUntilNext(nowMs: number): number {
  return EPOCH_MS + (puzzleNumber(nowMs) + 1) * DAY - nowMs;
}
/** Lower is better: fewer tries, then fewer moves, then earlier in the day. */
export function score(tries: number, moves: number, secsIntoDay: number): number {
  return tries * 1e9 + Math.min(moves, 999) * 1e6 + Math.min(secsIntoDay, 999999);
}
export function unscore(s: number): { tries: number; moves: number } {
  return { tries: Math.floor(s / 1e9), moves: Math.floor((s % 1e9) / 1e6) };
}

export type StreakRecord = { current: number; best: number; last: number };
export function nextStreak(prev: StreakRecord | null, n: number, today: number): StreakRecord {
  if (n !== today) return prev ?? { current: 0, best: 0, last: -1 };
  if (prev && prev.last === n) return prev;
  const current = prev && prev.last === n - 1 ? prev.current + 1 : 1;
  return { current, best: Math.max(prev?.best ?? 0, current), last: n };
}
export function shownStreak(rec: StreakRecord | null, today: number): Streak {
  if (!rec) return { current: 0, best: 0 };
  return { current: rec.last >= today - 1 ? rec.current : 0, best: rec.best };
}
export function postTitle(n: number, side: Side, par: number): string {
  return `Daily Chess #${n + 1}: ${sideName(side)} to move, mate in ${par}`;
}
