// Pure display helpers shared by the splash and the result card. No chess.js here: the splash imports it.
import { puzzleDate } from '../../shared/daily';
import type { ResultsResponse } from '../../shared/types';

/** "1 try", "1,204 tries". */
export const count = (n: number, one: string, many: string) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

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
export function splashStats(r: ResultsResponse): [played: string, pct?: string] {
  if (r.players === 0) return ['Be the first to solve it.'];
  const played = `${r.players.toLocaleString('en-US')} played`;
  return r.firstTryPct === null ? [played] : [played, `${r.firstTryPct}% first try`];
}

/** "#18 · Thu 26 Nov" (puzzle numbers are 0-based internally; dates are UTC days). */
export function puzzleLabel(n: number): string {
  const date = puzzleDate(n).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `#${n + 1} · ${date}`;
}

const PIECE: Record<string, string> = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

// SAN read aloud: "Nxf6+" -> "knight takes f6, check". Screen readers mangle raw SAN.
export function sanWords(san: string): string {
  const m = /^([KQRBN])?[a-h]?[1-8]?(x)?([a-h][1-8])(?:=([QRBN]))?([+#])?$/.exec(san);
  const castle = /^O-O(-O)?([+#])?$/.exec(san);
  const tail = (mark: string | undefined) => (mark === '#' ? ', checkmate' : mark === '+' ? ', check' : '');
  if (castle) return `castles ${castle[1] ? 'queenside' : 'kingside'}${tail(castle[2])}`;
  if (!m) return san;
  const promo = m[4] ? `, promotes to ${PIECE[m[4]]}` : '';
  return `${PIECE[m[1] ?? ''] ?? 'pawn'} ${m[2] ? 'takes' : 'to'} ${m[3]}${promo}${tail(m[5])}`;
}
