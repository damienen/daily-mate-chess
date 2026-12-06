import { EPOCH_MS, FIRST_SHOWN_N } from './constants';
import type { Side, Streak } from './types';

export const DAY = 86400000;
export const sideName = (s: Side) => (s === 'w' ? 'White' : 'Black');

export function puzzleNumber(nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - EPOCH_MS) / DAY));
}
/** The number players see for puzzle `n`. */
export const shownNumber = (n: number) => n - FIRST_SHOWN_N + 1;
export function puzzleDate(n: number): Date {
  return new Date(EPOCH_MS + n * DAY);
}
/** Lower is better: fewer tries, then fewer moves, then sooner after the puzzle came out (capped at ~11 days). */
export function score(tries: number, moves: number, secsSinceRelease: number): number {
  return tries * 1e9 + Math.min(moves, 999) * 1e6 + Math.min(secsSinceRelease, 999999);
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
/** A word for the puzzle's Lichess rating. The pool's weekday bands fall into these: Monday Easy, Tuesday and
 *  Wednesday Medium, Thursday and Friday Hard, Saturday Very hard, Sunday Expert. */
export function difficulty(rating: number): string {
  if (rating < 1300) return 'Easy';
  if (rating < 1700) return 'Medium';
  if (rating < 2000) return 'Hard';
  if (rating < 2300) return 'Very hard';
  return 'Expert';
}
export function postTitle(n: number, p: { side: Side; par: number; rating: number }): string {
  return `Daily Mate #${shownNumber(n)} (${difficulty(p.rating)}): ${sideName(p.side)} to move, mate in ${p.par}`;
}
/** SAN moves with move numbers, starting from the position's own: "27. Qa5+ Kb7 28. Nd6+". */
export function lineText(startFen: string, sans: string[]): string {
  const f = startFen.split(' ');
  let white = f[1] !== 'b';
  let num = Number(f[5]) || 1;
  return sans
    .map((san, i) => {
      const label = white ? `${num}. ` : i === 0 ? `${num}… ` : '';
      if (!white) num++;
      white = !white;
      return label + san;
    })
    .join(' ');
}
