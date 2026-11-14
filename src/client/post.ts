import { isValidFenBoard } from '../shared/fen';
import type { PostData } from '../shared/types';

/** The post's data if it is well formed, else null (callers then wait for `/api/init`). */
export function readPost(d: unknown): PostData | null {
  const p = d as Partial<PostData> | null | undefined;
  if (!p || typeof p !== 'object') return null;
  const ok =
    Number.isInteger(p.n) && p.n! >= 0 &&
    (p.side === 'w' || p.side === 'b') &&
    Number.isInteger(p.par) && p.par! >= 1 && p.par! <= 20 &&
    typeof p.fen === 'string' && isValidFenBoard(p.fen);
  return ok ? { n: p.n!, fen: p.fen!, side: p.side!, par: p.par! } : null;
}
