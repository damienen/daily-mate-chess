export const OPPONENT_DEPTH = 12;
export const EPOCH_MS = Date.UTC(2026, 10, 9); // a Monday
export const MAX_WIN_MOVES = 40;
export const VERIFY_BUDGET_MS = 20000;
export const ENGINE_TIMEOUT_MS = 8000;
export const UCI_MOVE = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;
export const engineCommands = (fen: string): string[] => ['ucinewgame', `position fen ${fen}`, `go depth ${OPPONENT_DEPTH}`];
