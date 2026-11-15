export type Side = 'w' | 'b';
export type Puzzle = { id: string; fen: string; side: Side; par: number; rating: number; gameUrl: string };
export type PostData = { n: number; fen: string; side: Side; par: number };
export type PlayerState = { tries: number; solved: boolean; moves: number | null; commented: boolean };
export type Streak = { current: number; best: number };
export type InitResponse = {
  n: number; fen: string; side: Side; par: number;
  today: number; // server's current puzzle number
  todayPostId: string | null; // today's post, only on an older puzzle's post
  subscribed: boolean; // joined the subreddit through the game
  loggedIn: boolean; username: string | null;
  player: PlayerState; streak: Streak;
};
export type TryResponse = { tries: number };
export type ActionResponse = { ok: boolean };
export type LeaderRow = { rank: number; username: string; tries: number; moves: number };
export type ResultsResponse = {
  players: number; solved: number;
  firstTryPct: number | null;
  dist: number[]; // solvers by tries: 1, 2, 3, 4, 5, 6 or more
  top: LeaderRow[]; me: LeaderRow | null;
};
export type WinFailure = 'illegal' | 'mismatch' | 'busy' | 'not-mate' | 'too-long' | 'not-started' | 'logged-out';
export type ReplyResponse = { ok: true; move: string } | { ok: false; reason: 'illegal' | 'over' | 'busy' };
export type WinResponse =
  | { ok: true; tries: number; moves: number; streak: Streak; results: ResultsResponse }
  | { ok: false; reason: WinFailure };
