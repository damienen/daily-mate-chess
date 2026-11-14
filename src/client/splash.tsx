// SPIKE (throwaway): does Stockfish run in the post, and on the server?
import './index.css';

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';

const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';

const Spike = () => {
  const [log, setLog] = useState<string[]>([]);
  const add = (s: string) => setLog((l) => [...l, s]);

  const testClient = () => {
    const t0 = Date.now();
    try {
      const w = new Worker('/stockfish-19-lite-single.js');
      w.onerror = (e) => add(`client ERROR: ${e.message}`);
      w.onmessage = (ev) => {
        if (typeof ev.data === 'string' && ev.data.startsWith('bestmove')) {
          add(`client: ${ev.data} (${Date.now() - t0} ms)`);
          w.terminate();
        }
      };
      w.postMessage(`position fen ${FEN}`);
      w.postMessage('go depth 12');
    } catch (e) {
      add(`client ERROR: ${String(e)}`);
    }
  };

  const testServer = async () => {
    const t0 = Date.now();
    try {
      const r = await fetch(`/api/sf?fen=${encodeURIComponent(FEN)}`);
      add(`server: ${await r.text()} (round trip ${Date.now() - t0} ms)`);
    } catch (e) {
      add(`server ERROR: ${String(e)}`);
    }
  };

  const btn = 'bg-black text-white rounded px-4 h-10 cursor-pointer';
  return (
    <div className="flex flex-col items-center gap-3 p-4 min-h-screen bg-white text-black">
      <h1 className="font-bold">Stockfish spike</h1>
      <div className="flex gap-2">
        <button className={btn} onClick={testClient}>
          Test in post
        </button>
        <button className={btn} onClick={() => void testServer()}>
          Test on server
        </button>
      </div>
      <pre className="text-xs whitespace-pre-wrap w-full">{log.join('\n')}</pre>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Spike />
  </StrictMode>
);
