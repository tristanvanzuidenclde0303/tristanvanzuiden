import { useState } from 'react';
import { REAL_ORDERS_OFF, TRADING_DISCLAIMER, type ScreenAnswer, type ScreenMarket, type ScreenSetup } from '@sbos/types';
import { Button, Chip, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction } from '../useApi';

export type PaperPlan = { market: string; entry: number; stop: number; target: number; quantity: number };
const NAME: Record<string, string> = { NAS100USD: 'Nasdaq', XAUUSD: 'Goud' };
const way = (d: number) => (d > 0 ? 'omhoog' : d < 0 ? 'omlaag' : 'zijwaarts');
const span = (m: number) => (m >= 60 ? `${m / 60} uur` : `${m} min`);
const clock = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

/** Only looks and explains. Numbers come from the official price source; the picture is extra. There is no order button. */
export function TradingOverlay({ app, market: seen, answer, onPaper, onAsk }: { app?: string; market?: string; answer?: ScreenAnswer; onPaper: (p: PaperPlan) => void; onAsk: () => void }) {
  const [view, setView] = useState<'compare' | 'risks'>();
  const [picked, setMarket] = useState<string>();
  const market = picked ?? seen;
  const [data, setData] = useState<ScreenMarket>();
  const load = useAction(async () => setData(await api.screenMarket()));
  const open = (v: 'compare' | 'risks') => {
    setView(v);
    void load.run();
  };
  const t = answer?.trading;
  const found: [string, string | undefined][] = [
    ['Trend', t?.trend],
    ['Mogelijke setup', t?.setup],
    ['Belangrijkste risico', t?.risks[0]],
  ];
  const markets = [...new Set(data?.setups.map((s) => s.market))];
  const shown = data?.setups.filter((s) => s.market === market) ?? [];
  const best = shown.find((s) => s.plan && s.met === s.total && !s.plan.blocks.length);
  return (
    <section className="screen-trade" aria-label="Trading, alleen analyse">
      <div className="screen-chips">
        <Chip tone="cyan">SIGNAL ONLY</Chip>
        <Chip>{REAL_ORDERS_OFF}</Chip>
      </div>
      <dl className="screen-facts">
        {[
          ['Applicatie', app ?? 'onbekend'],
          ['Markt', t?.market ?? (seen && (NAME[seen] ?? seen)) ?? 'nog niet gelezen'],
          ['Tijdframe', t?.timeframe ?? 'nog niet gelezen'],
          ['Modus', 'Alleen analyse'],
          ['Broker', 'Read-only'],
          ['Laatste analyse', answer ? clock(answer.at) : 'nog geen'],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {t && (
        <ol className="screen-found">
          {found.map(([k, v]) => (
            <li key={k}>
              <strong>{k}:</strong> {v ?? 'niet betrouwbaar te zien.'}
            </li>
          ))}
        </ol>
      )}
      <div className="screen-chips">
        <Button small onClick={onAsk}>
          Vraag aan Copilot
        </Button>
        <Button small aria-pressed={view === 'compare'} onClick={() => open('compare')}>
          Vergelijk tijdframes
        </Button>
        <Button small aria-pressed={view === 'risks'} onClick={() => open('risks')}>
          Toon risico’s
        </Button>
        {t && (
          <Button small onClick={() => document.getElementById('screen-uitleg')?.scrollIntoView({ block: 'center' })}>
            Open volledige uitleg
          </Button>
        )}
      </div>
      {load.busy && <p className="muted">Officiële koersen ophalen.</p>}
      {load.error && <ErrorState error={load.error} />}
      {data && !load.busy && view === 'risks' && (
        <ul className="screen-points">
          {data.risks.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      {data && !load.busy && view === 'compare' && (
        <>
          {data.problems.map((p) => (
            <p key={p} className="screen-note">
              {p}
            </p>
          ))}
          {markets.length === 0 ? (
            <p>Geen betrouwbare conclusie: er zijn nu geen officiële koersen om te vergelijken.</p>
          ) : (
            <>
              <p>Welke markt wil je bekijken?</p>
              <div className="screen-chips">
                {markets.map((m) => (
                  <Button key={m} small aria-pressed={market === m} onClick={() => setMarket(m)}>
                    {NAME[m] ?? m}
                  </Button>
                ))}
              </div>
              {shown.map((s) => (
                <Setup key={`${s.market}${s.timeframe}`} s={s} />
              ))}
              {market && (
                <>
                  <p className="small muted">
                    Bron: {data.source}. Actieve strategie: {data.strategies.join(', ') || 'geen, dit zijn de vaste ICT-regels'}.
                  </p>
                  <Button small disabled={!best} onClick={() => best && onPaper({ market: best.market, ...best.plan! })}>
                    Maak paper trade
                  </Button>
                  {!best && <p className="small muted">{shown.find((s) => s.plan?.blocks.length)?.plan!.blocks[0] ?? 'Een paper trade kan pas als alle voorwaarden kloppen.'}</p>}
                </>
              )}
            </>
          )}
        </>
      )}
      {data && view && <p className="small muted">{TRADING_DISCLAIMER}</p>}
    </section>
  );
}

function Setup({ s }: { s: ScreenSetup }) {
  return (
    <div className="screen-setup">
      <p>
        <strong>Instap op {span(s.timeframe ?? 0)}:</strong> {s.met} van de {s.total} voorwaarden. {s.met < s.total ? 'Nog niet bevestigd.' : 'Alle voorwaarden kloppen, maar dat is geen zekerheid.'}
      </p>
      <p className="small muted">
        {s.trends.map((t) => `${span(t.timeframe)} ${way(t.direction)}`).join(', ')}. Koers {s.price.toLocaleString('nl-NL')} om {clock(s.at)}.
      </p>
      {s.missing[0] && <p className="small">Nog nodig: {s.missing[0]}.</p>}
    </div>
  );
}
