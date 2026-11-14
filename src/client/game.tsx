import '@ui-sdk/core/web.css';
import './index.css';
import { StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import { localOpponent } from './engine';
import { App, Waiting } from './game/App';
import { ErrorBoundary } from './ErrorBoundary';

// Start the init request as soon as the page opens. The engine starts once we know the puzzle isn't solved.
const load = () => api.init().catch(() => null);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<Waiting />}>
        <App first={load()} load={load} opponent={localOpponent} />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
);
