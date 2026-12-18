import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@sbos/ui/theme.css';
import './layout.css';
import { App } from './App';
import { registerServiceWorker } from './pwa';
import { offerUpdate } from './updates';

registerServiceWorker(offerUpdate);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
