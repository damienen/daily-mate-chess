import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { InitResponse } from '../../shared/types';
import { api } from '../api';
import { serverOpponent, type Opponent } from '../engine';
import { track } from '../platform';
import { createGame, legalTargets } from './core';

export type { FailKind, GameState, Phase, Promo } from './core';

/** One puzzle session for the loaded `init`; the rules live in `core.ts`. */
export function useGame(init: InitResponse, opponent: () => Opponent) {
  const [game] = useState(() =>
    createGame({
      fen: init.fen,
      tries: init.player.tries,
      solved: init.player.solved,
      api,
      opponent,
      serverOpponent,
      track,
    }),
  );
  // Start the device engine now (not for a solved puzzle); StrictMode's remount just makes a new one.
  useEffect(() => {
    game.warmUp();
    return () => game.dispose();
  }, [game]);
  const state = useSyncExternalStore(game.subscribe, game.get);
  const fen = state.fen;
  const targets = useCallback((from: string) => legalTargets(fen, from), [fen]);
  return { state, game, targets };
}
