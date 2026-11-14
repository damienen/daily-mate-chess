import './board.css';
import { Button } from '@ui-sdk/react/button';
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog';
import type { Side } from '../../shared/types';
import type { Promo } from '../game/core';
import { Piece } from './Piece';

const CHOICES: [Promo, string][] = [
  ['q', 'Queen'],
  ['r', 'Rook'],
  ['b', 'Bishop'],
  ['n', 'Knight'],
];

// Positioned over the element whose CSS `anchor-name` is `--board` (board.css), since it lives in the top layer.
export function PromotionPicker({ side, open, onPick, onCancel, returnFocus }: {
  side: Side;
  open: boolean;
  onPick: (p: Promo) => void;
  onCancel: () => void;
  returnFocus: () => HTMLElement | null | undefined;
}) {
  return (
    // A stray tap outside must not throw the move away: only Escape and Cancel cancel.
    <Dialog open={open} closeOnOutsidePress={false} onOpenChange={(next) => !next && onCancel()}>
      <DialogBackdrop className="promo-backdrop" />
      <DialogContent className="promo" initialFocus="[data-promo='q']" finalFocus={returnFocus}>
        <DialogTitle className="promo-title">Promote to</DialogTitle>
        <div className="promo-row">
          {CHOICES.map(([p, name]) => (
            <Button key={p} className="promo-btn" data-promo={p} aria-label={name} onClick={() => onPick(p)}>
              <Piece code={side + p.toUpperCase()} />
            </Button>
          ))}
        </div>
        <DialogClose className="promo-cancel">Cancel</DialogClose>
      </DialogContent>
    </Dialog>
  );
}
