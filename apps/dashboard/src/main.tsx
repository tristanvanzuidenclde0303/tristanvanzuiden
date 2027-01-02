import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/sora';
import '@sbos/ui/theme.css';
import './layout.css';
import './shell.css';
import './system.css';
import { App } from './App';
import { Intro } from './intro/Intro';
import { registerServiceWorker } from './pwa';
import { offerUpdate } from './updates';

registerServiceWorker(offerUpdate);

// A render error unmounts the whole tree; hand it to the boot guard in
// index.html so the user sees the message instead of an empty dark screen.
const bootGuard = window as unknown as { __sbosBootErrors?: string[]; __sbosShowBootGuard?: () => void };
createRoot(document.getElementById('root')!, {
  onUncaughtError(error) {
    console.error(error);
    bootGuard.__sbosBootErrors?.push(error instanceof Error ? `${error.message}\n${error.stack ?? ''}`.slice(0, 400) : String(error));
    setTimeout(() => bootGuard.__sbosShowBootGuard?.(), 0);
  },
}).render(
  <StrictMode>
    <App />
    <Intro />
  </StrictMode>,
);
