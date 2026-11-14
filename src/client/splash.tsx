import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Splash } from './splash/Splash';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>,
);
