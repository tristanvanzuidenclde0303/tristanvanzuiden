import { flushSync } from 'react-dom';
import { playSound } from '../voice/sounds';
import { brainOnScreen } from './BrainCanvas';
import { BRAIN_REGIONS, SECTION_REGION } from './brainModel';

/**
 * Changes the page. From the brain you fly into the area the page belongs to, and back out of it on return.
 * Between other pages, with reduced motion, or in a browser without view transitions: just the page.
 */
export function fly(from: string, to: string, change: () => void): void {
  const root = document.documentElement;
  const calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const busy = root.classList.contains('intro-closed') || root.classList.contains('intro-opening');
  if (from === to || (from !== 'command' && to !== 'command') || !document.startViewTransition || calm || busy || document.hidden) return change();
  const into = from === 'command';
  const region = BRAIN_REGIONS.find((r) => r.id === SECTION_REGION[into ? to : from]);
  const spot = into && region && brainOnScreen.place?.()(region.anchor);
  const box = document.querySelector('.brain3d__canvas')?.getBoundingClientRect();
  if (spot && box) {
    root.style.setProperty('--fly-x', `${Math.round(spot[0] - box.left)}px`);
    root.style.setProperty('--fly-y', `${Math.round(spot[1] - box.top)}px`);
  }
  root.dataset.fly = into ? 'in' : 'out';
  playSound(into ? 'dive' : 'rise');
  const flight = document.startViewTransition(() => flushSync(change));
  // a second click during the flight skips it; the page itself always changes
  flight.ready.catch(() => undefined);
  void flight.finished.catch(() => undefined).then(() => delete root.dataset.fly);
}
