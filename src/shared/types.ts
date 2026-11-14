export type Side = 'w' | 'b';
export type Puzzle = { id: string; fen: string; side: Side; par: number; rating: number; gameUrl: string };
export type PostData = { n: number; fen: string; side: Side; par: number };
export type PlayerState = { tries: number; solved: boolean; moves: number | null };
export type Streak = { current: number; best: number };
export type InitResponse = {
  n: number; fen: string; side: Side; par: number;
  today: number; // server's current puzzle number
  loggedIn: boolean; username: string | null;
  player: PlayerState; streak: Streak;
};
export type TryResponse = { tries: number };
export type LeaderRow = { rank: number; username: string; tries: number; moves: number };
export type ResultsResponse = {
  players: number; solved: number;
  firstTryPct: number | null; medianTries: number | null;
  top: LeaderRow[]; me: LeaderRow | null;
};
export type WinRequest = { moves: string[] }; // player moves, UCI, e.g. "e2e4", "e7e8q"
export type WinFailure = 'illegal' | 'mismatch' | 'busy' | 'not-mate' | 'too-long' | 'not-started' | 'logged-out';
export type ReplyRequest = { moves: string[] };
export type ReplyResponse = { ok: true; move: string } | { ok: false; reason: 'illegal' | 'over' | 'busy' };
export type WinResponse =
  | { ok: true; tries: number; moves: number; streak: Streak; results: ResultsResponse }
  | { ok: false; reason: WinFailure };
