/** Placement field of a FEN as 64 squares, a8..h1. No rules, just parsing. */
export function parseFenBoard(fen: string): (string | null)[] {
  const out: (string | null)[] = [];
  for (const ch of (fen.split(' ')[0] ?? '').replace(/\//g, '')) {
    if (ch >= '1' && ch <= '8') for (let i = 0; i < +ch; i++) out.push(null);
    else out.push(ch);
  }
  return out;
}
