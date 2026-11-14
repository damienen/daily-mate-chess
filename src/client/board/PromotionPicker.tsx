import './board.css';
import type { Side } from '../../shared/types';
import { Piece } from './Piece';

type Promo = 'q' | 'r' | 'b' | 'n';
const CHOICES: [Promo, string][] = [
  ['q', 'queen'],
  ['r', 'rook'],
  ['b', 'bishop'],
  ['n', 'knight'],
];

/** Four-piece promotion choice. The caller decides where it sits (usually over the board). */
export function PromotionPicker({ side, onPick, onCancel }: { side: Side; onPick: (p: Promo) => void; onCancel: () => void }) {
  return (
    <div className="promo" role="dialog" aria-label="Promote pawn">
      <p className="promo-title">Promote to</p>
      <div className="promo-row">
        {CHOICES.map(([p, name]) => (
          <button key={p} type="button" className="promo-btn" aria-label={name} onClick={() => onPick(p)}>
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
