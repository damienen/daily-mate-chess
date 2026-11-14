import './index.css';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { localOpponent } from './engine';
import { App, Waiting } from './game/App';

// Start the engine and the init request as soon as the page opens; both take a moment.
const opponent = localOpponent();
const load = () => api.init().catch(() => null);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense fallback={<Waiting />}>
      <App first={load()} load={load} opponent={opponent} />
    </Suspense>
  </StrictMode>,
);
