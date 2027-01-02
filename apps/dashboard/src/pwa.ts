/**
 * Service worker registration (production builds only; dev never caches).
 * Calls onUpdate when a new version is waiting, so the UI can ask the user
 * to reload instead of swapping code under them.
 */
export function registerServiceWorker(onUpdate: (apply: () => void) => void): void {
  if (!('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) {
    // A worker left over from a production preview would serve stale files in dev.
    void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
    return;
  }
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      const offer = (worker: ServiceWorker) =>
        onUpdate(() => {
          worker.postMessage({ type: 'SKIP_WAITING' });
        });
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
        });
      });
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading) return;
        reloading = true;
        window.location.reload();
      });
      // Check for a new version every hour while the app is open.
      setInterval(() => void reg.update(), 60 * 60 * 1000);
    } catch (err) {
      console.warn('[pwa] service worker registration failed', err);
    }
  });
}

/** Version of the active service worker, or undefined in dev / when none is installed. */
export async function installedVersion(): Promise<{ version: string; files: number } | undefined> {
  const worker = navigator.serviceWorker?.controller;
  if (!worker) return undefined;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(undefined), 1500);
    channel.port1.onmessage = (e) => (clearTimeout(timer), resolve(e.data));
    worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}

/**
 * Removes the offline copy: unregisters the service worker and deletes its caches.
 * The installed app keeps working online; the next production load installs it again.
 */
export async function removeOfflineCopy(): Promise<number> {
  const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
  await Promise.all(regs.map((r) => r.unregister()));
  const keys = (await caches?.keys()) ?? [];
  const ours = keys.filter((k) => k.startsWith('sbos-shell-'));
  await Promise.all(ours.map((k) => caches.delete(k)));
  return ours.length;
}

/** True when running as the installed app (its own window). */
export function isStandalone(): boolean {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: window-controls-overlay)').matches || (navigator as { standalone?: boolean }).standalone === true;
}
