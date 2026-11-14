import './board.css';
import { useEffect, useRef } from 'react';
import type { Side } from '../../shared/types';
import { Piece } from './Piece';

type Promo = 'q' | 'r' | 'b' | 'n';
const CHOICES: [Promo, string][] = [
  ['q', 'queen'],
  ['r', 'rook'],
  ['b', 'bishop'],
  ['n', 'knight'],
];

/** Four-piece promotion choice. The caller decides where it sits (usually over the board). Escape cancels. */
export function PromotionPicker({ side, onPick, onCancel }: { side: Side; onPick: (p: Promo) => void; onCancel: () => void }) {
  const first = useRef<HTMLButtonElement>(null);
  useEffect(() => first.current?.focus(), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return (
    <div className="promo" role="dialog" aria-modal="true" aria-label="Promote pawn">
      <p className="promo-title">Promote to</p>
      <div className="promo-row">
        {CHOICES.map(([p, name], i) => (
          <button
            key={p}
            ref={i === 0 ? first : undefined}
            type="button"
            className="promo-btn"
            aria-label={name}
            onClick={() => onPick(p)}
          >
            <Piece code={side + p.toUpperCase()} />
          </button>
        ))}
      </div>
      <button type="button" className="promo-cancel" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
