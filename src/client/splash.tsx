import '@ui-sdk/core/web.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './ErrorBoundary';
import { Splash } from './splash/Splash';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Splash />
    </ErrorBoundary>
  </StrictMode>,
);
