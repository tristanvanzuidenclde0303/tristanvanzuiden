import { useEffect, useState } from 'react';

/** Tiny store between the service worker registration and the React tree. */
let pending: (() => void) | undefined;
const listeners = new Set<() => void>();

export function offerUpdate(apply: () => void): void {
  pending = apply;
  listeners.forEach((l) => l());
}

export function useUpdateAvailable(): (() => void) | undefined {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return pending;
}

/** navigator.onLine with live updates. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}
let installEvent: InstallPromptEvent | undefined;
const installListeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as InstallPromptEvent;
    installListeners.forEach((l) => l());
  });
  window.addEventListener('appinstalled', () => {
    installEvent = undefined;
    installListeners.forEach((l) => l());
  });
}

/** The browser's install prompt (Chrome/Edge), when it offers one. */
export function useInstallPrompt(): (() => Promise<boolean>) | undefined {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    installListeners.add(l);
    return () => void installListeners.delete(l);
  }, []);
  if (!installEvent) return undefined;
  const ev = installEvent;
  return async () => {
    await ev.prompt();
    const { outcome } = await ev.userChoice;
    installEvent = undefined;
    installListeners.forEach((l) => l());
    return outcome === 'accepted';
  };
}
