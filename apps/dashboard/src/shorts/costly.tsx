import { useCallback, useRef, useState } from 'react';
import { Button } from '@sbos/ui';
import { ApiError } from '../api';

/** An action that may cost money: the server names the amount first, and only your "yes" sends it again. */
export function useCostly<A extends unknown[], R>(fn: (costOk: boolean | undefined, ...args: A) => Promise<R>, onDone: (r: R) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [ask, setAsk] = useState<{ text: string; args: A }>();
  const latest = useRef({ fn, onDone });
  latest.current = { fn, onDone };
  const go = useCallback(async (ok: boolean | undefined, args: A) => {
    setBusy(true);
    setError(undefined);
    setAsk(undefined);
    try {
      latest.current.onDone(await latest.current.fn(ok, ...args));
    } catch (e) {
      const text = e instanceof Error ? e.message : String(e);
      if (e instanceof ApiError && e.status === 409 && text.startsWith('Dit kost ongeveer')) setAsk({ text: text.replace(/\s*Bevestig dat eerst\.\s*$/, ''), args });
      else setError(text);
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, ask, run: (...args: A) => void go(undefined, args), yes: () => ask && void go(true, ask.args), no: () => setAsk(undefined) };
}

export function CostQuestion({ action }: { action: { ask?: { text: string }; busy: boolean; yes: () => void; no: () => void } }) {
  if (!action.ask) return null;
  return (
    <div className="sf-cost" role="alert">
      <span>{action.ask.text}</span>
      <Button small variant="primary" disabled={action.busy} onClick={action.yes}>
        Ja, doe dit
      </Button>
      <Button small onClick={action.no}>
        Nee
      </Button>
    </div>
  );
}
