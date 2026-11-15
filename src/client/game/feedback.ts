import { useEffect, useRef } from 'react';
import type { GameState } from './core';

// Sound and haptics for moves. The sounds are synthesized (no audio files to bundle or license) and quiet.
// Vibration only exists on Android; everywhere else `navigator.vibrate` is missing and nothing happens.

const KEY = 'daily-chess-muted';
let muted = false;
try {
  muted = localStorage.getItem(KEY) === '1';
} catch {
  // storage blocked: sound stays on for this visit
}
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;

// Browsers only start audio from a user gesture, so the context is made (or woken) on a press or key.
const wake = () => {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    void ctx.resume();
  } catch {
    // no Web Audio: silent
  }
};
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', wake, { passive: true });
  window.addEventListener('keydown', wake);
  // Reddit's rule: no sound from a post the player is not looking at. The next press wakes it again.
  document.addEventListener('visibilitychange', () => document.hidden && void ctx?.suspend());
}

/** One soft sine note that dies away over `ms`. */
function tone(freq: number, ms: number, after = 0, gain = 0.12) {
  if (muted || document.hidden || ctx?.state !== 'running') return;
  const t = ctx.currentTime + after;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + ms / 1000);
}

const buzz = (pattern: number | number[]) => {
  try {
    if (!document.hidden) navigator.vibrate?.(pattern);
  } catch {
    // not allowed here
  }
};

export const fx = {
  move(own: boolean) {
    tone(220, 70);
    if (own) buzz(8);
  },
  capture(own: boolean) {
    tone(165, 90);
    tone(110, 90, 0.03);
    if (own) buzz(14);
  },
  illegal() {
    tone(98, 60, 0, 0.08);
    buzz(25);
  },
  mate() {
    tone(392, 160);
    tone(523.25, 260, 0.14);
    buzz([12, 60, 24]);
  },
  fail() {
    tone(196, 160);
    tone(146.83, 260, 0.14);
  },
};

export const sound = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  muted: () => muted,
  toggle() {
    muted = !muted;
    try {
      localStorage.setItem(KEY, muted ? '1' : '0');
    } catch {
      // not remembered
    }
    wake();
    for (const l of listeners) l();
  },
};

/** Plays a sound for each new move and for the end of a try. The player moves first, so odd plies are theirs. */
export function useFeedback(state: GameState) {
  const seen = useRef({ plies: state.sans.length, phase: state.phase });
  useEffect(() => {
    const prev = seen.current;
    seen.current = { plies: state.sans.length, phase: state.phase };
    const plies = state.sans.length;
    if (plies > prev.plies) {
      const san = state.sans[plies - 1]!;
      const own = plies % 2 === 1;
      if (san.endsWith('#')) fx[own ? 'mate' : 'fail']();
      else if (san.includes('x')) fx.capture(own);
      else fx.move(own);
    } else if (state.phase === 'failed' && prev.phase !== 'failed' && state.fail !== 'mated') fx.fail();
  }, [state]);
}
