/** Placement field of a FEN as 64 squares, a8..h1. No rules, just parsing. */
export function parseFenBoard(fen: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (const ch of (fen.split(' ')[0] ?? '').replace(/\//g, '')) {
    if (ch >= '1' && ch <= '8') for (let i = 0; i < +ch; i++) out.push(null);
    else out.push(ch);
  }
  return out;
}

/** True when the placement field of `fen` is exactly 8 ranks of 8 squares with valid piece letters. */
export function isValidFenBoard(fen: string): boolean {
  const ranks = (fen.split(' ')[0] ?? '').split('/');
  return ranks.length === 8 && ranks.every((r) => /^[1-8pnbrqkPNBRQK]+$/.test(r) && parseFenBoard(r).length === 8);
}
