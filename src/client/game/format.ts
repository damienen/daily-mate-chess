// Pure display helpers shared by the splash and the result card. No chess.js here: the splash imports it.
import { puzzleDate } from '../../shared/daily';
import type { ResultsResponse } from '../../shared/types';

/** "1 try", "1,204 tries". */
export const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export const triesMoves = (tries: number, moves: number) => `${count(tries, 'try', 'tries')} · ${count(moves, 'move', 'moves')}`;

/** hh:mm:ss, rounded up so it reads 00:00:00 only once the time is actually up. */
export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((v) => String(v).padStart(2, '0')).join(':');
}

/** "38% first try · median 4 tries"; parts that are unknown are left out, null when nobody has played. */
export function community(r: ResultsResponse): string | null {
  if (r.players === 0) return null;
  const parts: string[] = [];
  if (r.firstTryPct !== null) parts.push(`${Math.round(r.firstTryPct)}% first try`);
  // The server's last bucket is "6 or more".
  if (r.medianTries !== null) parts.push(r.medianTries >= 6 ? 'median 6+ tries' : `median ${count(r.medianTries, 'try', 'tries')}`);
  return parts.length ? parts.join(' · ') : null;
}

/** The splash's one stats line. */
export function splashStats(r: ResultsResponse): string {
  if (r.players === 0) return 'Be the first to solve it.';
  const pct = r.firstTryPct === null ? '' : ` · ${Math.round(r.firstTryPct)}% first try`;
  return `${r.players.toLocaleString('en-US')} played${pct}`;
}

/** "#18 · Thu 26 Nov" (puzzle numbers are 0-based internally; dates are UTC days). */
export function puzzleLabel(n: number): string {
  const date = puzzleDate(n).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `#${n + 1} · ${date}`;
}
