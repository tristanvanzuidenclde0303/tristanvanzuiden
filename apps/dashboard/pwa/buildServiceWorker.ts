import { createHash } from 'node:crypto';

/** Files every install needs, besides the built bundle. */
export const SHELL_FILES = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/maskable-512.png', '/icons/apple-touch-icon.png', '/icons/favicon-32.png'];

/**
 * Fills in pwa/sw.template.js: the exact list of files to cache and a version
 * derived from them, so every new build shows the in-app update prompt.
 * Never lists anything under /api/: personal data is not cached.
 */
export function buildServiceWorker(template: string, builtFiles: string[]): { source: string; version: string; assets: string[] } {
  const built = builtFiles.map((f) => (f.startsWith('/') ? f : `/${f}`)).filter((f) => !f.startsWith('/api/') && !f.endsWith('.map'));
  const assets = [...new Set([...SHELL_FILES, ...built])];
  const version = createHash('sha256').update([...built].sort().join('|')).update(template).digest('hex').slice(0, 12);
  const source = template.replace('__VERSION__', version).replace('__ASSETS__', JSON.stringify(assets, null, 2));
  return { source, version, assets };
}
