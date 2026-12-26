import { useState } from 'react';
import type { Connector } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';

/** Who sends the bill for what. The app never buys, tops up or changes anything there. */
export function Payments() {
  const list = useApi(() => api.connectors(), []);
  const paid = Array.isArray(list.data) ? list.data.filter((c) => c.billing) : [];
  return (
    <section className="glass company__wide" aria-labelledby="c-pay">
      <h2 id="c-pay" className="home__heading">
        Betalen en facturen
      </h2>
      {list.error && <ErrorState error={list.error} onRetry={list.reload} />}
      <ul className="side-list">
        {paid.map((c) => (
          <li key={c.id}>
            <Billing connector={c} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The official payment page, and what the provider itself tells about your credit. */
export function Billing({ connector: c, here }: { connector: Connector; /** Already on the page with the switch and the limit. */ here?: boolean }) {
  const check = useAction(api.connectorBilling);
  const [answer, setAnswer] = useState<string>();
  if (!c.billing) return null;
  return (
    <div className="stack-s">
      <strong>{c.billing.provider}</strong>
      <p className="small">{c.billing.note}</p>
      <div className="inline-actions">
        <a className="ui-btn ui-btn--sm" href={c.billing.url} target="_blank" rel="noreferrer noopener">
          Open officiële betaalpagina
        </a>
        <Button small disabled={check.busy} onClick={() => void check.run(c.id).then((r) => r && setAnswer(r.text))}>
          Billing-status controleren
        </Button>
        {!here && (
          <a className="small" href="#/settings">
            Testen, limiet of uitschakelen
          </a>
        )}
      </div>
      {answer && (
        <p className="small" role="status">
          {answer}
        </p>
      )}
      {check.error && <ErrorState error={check.error} />}
    </div>
  );
}
