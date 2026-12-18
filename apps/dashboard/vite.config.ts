import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { buildServiceWorker } from './pwa/buildServiceWorker';

const apiProxy = { '/api': { target: process.env.API_URL ?? 'http://127.0.0.1:8787', changeOrigin: false } };

/**
 * Emits dist/sw.js from pwa/sw.template.js with the exact list of built
 * files and a version derived from them, so every new build triggers the
 * in-app "new version available" prompt. Only runs for `vite build`.
 */
function serviceWorker(): Plugin {
  return {
    name: 'sbos-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const template = readFileSync(resolve(import.meta.dirname, 'pwa/sw.template.js'), 'utf8');
      const { source } = buildServiceWorker(template, Object.keys(bundle));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: { host: '127.0.0.1', port: 5173, proxy: apiProxy },
  // Still bound to 127.0.0.1: other devices only get in through `tailscale serve`,
  // which forwards your private Tailscale address (*.ts.net) here. See docs/setup.md.
  preview: { host: '127.0.0.1', port: 4173, proxy: apiProxy, allowedHosts: ['.ts.net'] },
});
