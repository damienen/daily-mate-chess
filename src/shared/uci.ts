import { OPPONENT_DEPTH } from './constants';

export function engineCommands(fen: string): string[] {
  return ['ucinewgame', `position fen ${fen}`, `go depth ${OPPONENT_DEPTH}`];
}
