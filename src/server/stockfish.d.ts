declare module 'stockfish/bin/stockfish-19-lite-single.js' {
  type StockfishEngine = {
    listener: (line: string) => void;
    processCommand(cmd: string): void;
    terminate(): void;
  };
  export default function initEngine(): StockfishEngine;
}
