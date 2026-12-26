import { useEffect, useRef, useState } from 'react';
import { Button } from '@sbos/ui';

/** Second key after "g": go to a section. Mnemonic in Dutch where it helps. */
export const GO_KEYS: Record<string, { section: string; label: string }> = {
  c: { section: 'command', label: 'Command Center' },
  o: { section: 'company', label: 'Company Overzicht' },
  w: { section: 'planning', label: 'Weekplanning' },
  e: { section: 'agents', label: 'Agents (employees)' },
  q: { section: 'queue', label: 'Task Queue' },
  u: { section: 'costs', label: 'Kosten (uitgaven)' },
  b: { section: 'brain', label: 'Second Brain' },
  s: { section: 'content', label: 'Content Studio (schrijven)' },
  v: { section: 'video', label: 'Video Studio' },
  l: { section: 'code', label: 'Code Lab' },
  t: { section: 'trading', label: 'Trading Lab' },
  d: { section: 'screen', label: 'Screen Copilot (display)' },
  p: { section: 'projects', label: 'Projects' },
  k: { section: 'skills', label: 'Skills' },
  a: { section: 'automations', label: 'Automations' },
  m: { section: 'memory', label: 'Memory' },
  r: { section: 'research', label: 'Research (op internet zoeken)' },
  i: { section: 'settings', label: 'Settings (instellingen)' },
  g: { section: 'approvals', label: 'Approval Center (goedkeuren)' },
};

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = isMac ? '⌘' : 'Ctrl';

function typing(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

/** Focus the command bar, after the Command Center has rendered it. */
function focusCommandBar(tries = 10) {
  const el = document.getElementById('cmd') as HTMLInputElement | null;
  if (el) {
    el.focus();
    // Typing replaces what was there, so a new command never sticks to the previous one.
    el.select();
  } else if (tries > 0) setTimeout(() => focusCommandBar(tries - 1), 30);
}

/**
 * Global shortcuts. They never fire while you type in a field, except
 * Ctrl/⌘+K, which always jumps to the command bar.
 */
export function useShortcuts(navigate: (section: string) => void, current: string): { helpOpen: boolean; closeHelp: () => void } {
  const [helpOpen, setHelpOpen] = useState(false);
  const pendingG = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (current !== 'command') navigate('command');
        focusCommandBar();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      if (pendingG.current !== undefined) {
        window.clearTimeout(pendingG.current);
        pendingG.current = undefined;
        const go = GO_KEYS[e.key.toLowerCase()];
        if (go) {
          e.preventDefault();
          navigate(go.section);
          // Move focus to the content so the next Tab starts there.
          setTimeout(() => document.getElementById('main')?.focus(), 0);
        }
        return;
      }
      if (e.key === 'g') {
        pendingG.current = window.setTimeout(() => (pendingG.current = undefined), 1200);
      } else if (e.key === '/') {
        e.preventDefault();
        if (current !== 'command') navigate('command');
        focusCommandBar();
      } else if (e.key === '?') {
        e.preventDefault();
        setHelpOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, current]);

  return { helpOpen, closeHelp: () => setHelpOpen(false) };
}

export function ShortcutHelp({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
      // Keep Tab inside the dialog: it has one button.
      if (e.key === 'Tab') {
        e.preventDefault();
        closeRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);
  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="shortcut-title" onClick={(e) => e.stopPropagation()}>
        <div className="row-between">
          <h2 id="shortcut-title">Sneltoetsen</h2>
          <Button ref={closeRef} small onClick={onClose}>
            Sluiten
          </Button>
        </div>
        <table className="table shortcut-table">
          <tbody>
            <tr>
              <td>
                <kbd>{MOD}</kbd> + <kbd>K</kbd> of <kbd>/</kbd>
              </td>
              <td>Naar de commandobalk</td>
            </tr>
            <tr>
              <td>
                <kbd>?</kbd>
              </td>
              <td>Dit overzicht</td>
            </tr>
            <tr>
              <td>
                <kbd>Esc</kbd>
              </td>
              <td>Sluiten, of spraak stoppen</td>
            </tr>
            <tr>
              <td>
                <kbd>Spatie</kbd> ingedrukt op de microfoonknop
              </td>
              <td>Push-to-talk</td>
            </tr>
            <tr>
              <td>
                <kbd>Shift</kbd> + <kbd>Esc</kbd>
              </td>
              <td>Screen Copilot meteen stoppen</td>
            </tr>
            {Object.entries(GO_KEYS).map(([key, go]) => (
              <tr key={key}>
                <td>
                  <kbd>g</kbd> dan <kbd>{key}</kbd>
                </td>
                <td>{go.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">Sneltoetsen werken niet terwijl je in een tekstveld typt (behalve {MOD}+K).</p>
      </div>
    </div>
  );
}
