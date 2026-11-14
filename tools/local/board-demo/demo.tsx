import '../../../src/client/index.css';
import { useCallback, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Chess, type Square } from 'chess.js';
import { Board } from '../../../src/client/board/Board';
import { StaticBoard } from '../../../src/client/board/StaticBoard';
import { PromotionPicker } from '../../../src/client/board/PromotionPicker';

const START = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

function Live({ side }: { side: 'w' | 'b' }) {
  const [game] = useState(() => new Chess(START));
  const [fen, setFen] = useState(game.fen());
  const [last, setLast] = useState<{ from: string; to: string } | null>(null);
  const [shake, setShake] = useState(0);
  const targets = useCallback((from: string) => game.moves({ square: from as Square, verbose: true }).map((m) => m.to), [game, fen]);
  const check = game.inCheck() ? game.board().flat().find((p) => p && p.type === 'k' && p.color === game.turn())!.square : null;
  return (
    <div>
      <Board fen={fen} orientation={side} interactive legalTargets={targets} lastMove={last} checkSquare={check} shake={shake}
        onMove={(from, to) => {
          try { game.move({ from, to, promotion: 'q' }); } catch { setShake((s) => s + 1); return; }
          setLast({ from, to }); setFen(game.fen());
          // auto-reply with a random move so both sides play
          setTimeout(() => { const ms = game.moves({ verbose: true }); const m = ms[Math.floor(Math.random() * ms.length)]; if (m) { game.move(m); setLast({ from: m.from, to: m.to }); setFen(game.fen()); } }, 400);
        }} />
      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}><button onClick={() => setShake((s) => s + 1)}>shake</button></p>
    </div>
  );
}

function App() {
  return (
    <main style={{ padding: '16px', display: 'grid', gap: 24, maxWidth: 1200 }}>
      <h1 style={{ fontSize: 28, fontWeight: 600, margin: 0 }}>Daily Chess <span style={{ color: 'var(--accent-text)' }}>#12</span></h1>
      <p style={{ margin: 0, color: 'var(--ink-2)' }}>White to move · Par: mate in 4 · <span style={{ fontFamily: 'var(--font-mono)' }}>1. e4 e5 2. Bc4 Nc6</span></p>
      <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <Live side="w" />
        <Live side="b" />
        <StaticBoard fen="6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1" orientation="w" />
        <div><PromotionPicker side="w" onPick={() => {}} onCancel={() => {}} /> <PromotionPicker side="b" onPick={() => {}} onCancel={() => {}} /></div>
      </div>
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
