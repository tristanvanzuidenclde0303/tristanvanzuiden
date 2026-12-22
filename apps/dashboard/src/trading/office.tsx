import { useState, type FormEvent } from 'react';
import { BOT_LIMIT_DEFAULTS, PAPER_MIN_DAYS, PAPER_MIN_TRADES, TRADING_AGENTS, TRADING_AGENT_GROUPS, type AgentStatus, type BotTrade, type TradingAgentId, type TradingAgentView, type TradingBotOverview } from '@sbos/types';
import { Button, Chip, ErrorState, Field, Panel } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { Bot } from '../company/Workshop';
import '../company/team.css';
import { ICT_ACCOUNT, SIMPLE } from './bot';
import { money } from './panels';

const isOn = (o: TradingBotOverview) => o.monitor.on && o.source.state !== 'off';
const follows = (a: TradingBotOverview['accounts'][number]) => ICT_ACCOUNT.instruments.every((i) => a.instruments.includes(i));
/** By name too: an account made earlier still has the old markets until you approve the change. */
export const mainAccount = (o: TradingBotOverview) => o.accounts.find(follows) ?? o.accounts.find((a) => a.name === ICT_ACCOUNT.name);

/** The bot in one panel: is it on, how much may it practise with, and what is the one thing left to do. */
export function StartPanel({ o, reload }: { o: TradingBotOverview; reload: () => void }) {
  const source = useAction(api.setBotSource);
  const monitor = useAction(api.setBotMonitor);
  const make = useAction(api.createBotAccount);
  const update = useAction(api.updateBotAccount);
  const ask = useAction(async (id: string, switchMarkets: boolean) => {
    // Real futures cost far less than crypto, and with these markets the normal volume limit fits again.
    if (switchMarkets) await api.updateBotAccount(id, { instruments: ICT_ACCOUNT.instruments, feePct: ICT_ACCOUNT.feePct, slippagePct: ICT_ACCOUNT.slippagePct, limits: { minVolume24h: BOT_LIMIT_DEFAULTS.minVolume24h } });
    for (const s of await api.botStrategies()) {
      if ([...s.activeOn, ...s.pendingOn].includes(id)) continue;
      await api.runBotBacktest(s.id, { accountId: id });
      await api.setBotStrategy(s.id, { accountId: id, on: true });
    }
    return true;
  });
  const main = mainAccount(o);
  const on = isOn(o);
  const stopped = o.system.level === 'stopped';
  const practising = !!main?.strategies.length;
  const busy = source.busy || monitor.busy;
  const error = source.error ?? monitor.error ?? make.error ?? update.error ?? ask.error;
  const [title, text] = stopped
    ? ['De bot is gestopt', o.system.text]
    : !on
      ? ['De bot staat uit', 'Zet hem aan, dan volgt hij de markt voor je.']
      : practising
        ? ['De bot oefent voor je', 'Hij pakt signalen die door alle controles komen, met nepgeld.']
        : ['De bot kijkt mee, maar handelt nog niet', 'Hij heeft eerst jouw toestemming nodig om te oefenen.'];
  const power = async () => {
    if (!on && o.source.state === 'off' && !(await source.run(true))) return;
    if (await monitor.run({ on: !on, night: o.monitor.night })) reload();
  };
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const startingCapital = Number(new FormData(e.currentTarget).get('budget'));
    if (await (main ? update.run(main.id, { startingCapital }) : make.run({ ...ICT_ACCOUNT, startingCapital }))) reload();
  };
  const result = main ? main.state.equity - main.startingCapital : 0;
  return (
    <Panel title="Jouw tradingbot" className="tcc__wide">
      <div className="tstart">
        <div className="tstart__state">
          <strong className={on && !stopped ? 'is-on' : ''}>{title}</strong>
          <span className="muted">{text}</span>
          <div className="row">
            <Button variant={on ? 'default' : 'primary'} disabled={busy || (stopped && !on)} onClick={power}>
              {on ? 'Bot uitzetten' : 'Bot aanzetten'}
            </Button>
            {on && o.positions.length > 0 && <span className="muted small">Uit betekent ook: open oefentrades worden niet bewaakt.</span>}
          </div>
        </div>
        <form className="tstart__budget" onSubmit={save} key={main?.startingCapital}>
          <Field label={`Oefenbudget (${main?.currency ?? 'USD'}, nepgeld)`}>{(id) => <input id={id} className="ui-input" name="budget" type="number" min="100" max="1000000" step="1" required defaultValue={main?.startingCapital ?? 10_000} />}</Field>
          <Button type="submit" small disabled={make.busy || update.busy}>
            Budget opslaan
          </Button>
          {main && (
            <span className="small">
              Nu {money(main.state.equity, main.currency)}, resultaat {money(result, main.currency)}
            </span>
          )}
        </form>
      </div>
      {o.approvals > 0 ? (
        <div className="tstart__next">
          <span>
            <strong>De bot wacht op jou</strong>
            <span className="muted small">{o.approvals === 1 ? 'Er staat 1 verzoek klaar.' : `Er staan ${o.approvals} verzoeken klaar.`} Pas na jouw ja gaat hij oefenen.</span>
          </span>
          <Button variant="primary" onClick={() => (window.location.hash = '/approvals')}>
            Verzoeken bekijken
          </Button>
        </div>
      ) : (
        main &&
        on &&
        !stopped &&
        (!follows(main) || !main.strategies.some((s) => s.startsWith('ict-'))) && (
          <div className="tstart__next">
            <span>
              <strong>{practising ? 'Zet ICT op de kleine chart aan' : 'Laat de bot oefenen'}</strong>
              <span className="muted small">Test de strategieën op oude koersen en zet de verzoeken klaar: richting op 4 uur en 1 uur, instap op 1 en 2 minuten.{!follows(main) && ' De rekening stapt over op betere koersen van Nasdaq en goud.'}</span>
            </span>
            <Button variant="primary" disabled={ask.busy} onClick={async () => (await ask.run(main.id, !follows(main)), reload())}>
              {ask.busy ? 'Bezig met testen' : 'Testen en aanvragen'}
            </Button>
          </div>
        )
      )}
      {error && <ErrorState error={error} />}
    </Panel>
  );
}

const GLYPH: Record<TradingAgentId, string> = { orchestrator: '◎', market: '⌕', technical: '◬', macro: '▦', news: '✉', strategy: '◈', backtest: '↻', paper: '▶', risk: '!', portfolio: '◔', compliance: '✓', broker: '⇄', execution: '✕', journal: '✎', performance: '€' };
const SIGNAL: Record<AgentStatus, string> = { working: 'gold', waiting: 'violet', error: 'rose', paused: 'silver', idle: 'silver' };

/** What a figure does follows from what the bot really does: no movement when nothing runs. */
export function deskOf(id: TradingAgentId, o: TradingBotOverview, last?: TradingAgentView['last'], now = Date.now()): { status: AgentStatus; text: string } {
  if (o.system.level === 'stopped') return { status: 'paused', text: 'stilgezet' };
  if (id === 'execution') return { status: 'paused', text: 'op slot' };
  if (!isOn(o)) return { status: 'idle', text: 'bot staat uit' };
  if (o.monitor.asleep) return { status: 'paused', text: 'slaapt' };
  if (o.source.state === 'error' && ['market', 'technical', 'broker'].includes(id)) return { status: 'error', text: 'geen koersen' };
  if (id === 'orchestrator' && o.approvals > 0) return { status: 'waiting', text: 'wacht op jou' };
  if (id === 'paper') {
    if (o.positions.length) return { status: 'working', text: `bewaakt ${o.positions.length} ${o.positions.length === 1 ? 'trade' : 'trades'}` };
    return o.accounts.some((a) => a.strategies.length) ? { status: 'idle', text: 'wacht op een setup' } : { status: 'waiting', text: 'mag nog niet oefenen' };
  }
  if (last?.status === 'geen_data') return { status: 'idle', text: 'geen gegevens' };
  const fresh = !!last && now - Date.parse(last.timestamp) < 3 * o.monitor.intervalMin * 60_000;
  return fresh ? { status: 'working', text: 'aan het werk' } : { status: 'idle', text: 'wacht op een setup' };
}

/** Every trading agent at its own desk, in four rooms. */
export function Office({ o }: { o: TradingBotOverview }) {
  const agents = useApi(() => api.botAgents(), [o.monitor.lastRunAt]);
  const [open, setOpen] = useState<TradingAgentId>();
  const last = (id: TradingAgentId) => (Array.isArray(agents.data) ? agents.data.find((a) => a.id === id)?.last : undefined);
  const desks = TRADING_AGENTS.map((a) => ({ ...a, ...deskOf(a.id, o, last(a.id)) }));
  const working = desks.filter((d) => d.status === 'working').length;
  const picked = desks.find((d) => d.id === open);
  return (
    <section className="workshop toffice tcc__wide" aria-label="Het kantoor">
      <p className="workshop__summary" aria-live="polite">
        {working === 0 ? 'Niemand is aan het werk.' : `${working} van ${desks.length} agents zijn aan het werk.`} Klik op een bureau voor uitleg.
      </p>
      {agents.error && <ErrorState error={agents.error} onRetry={agents.reload} />}
      {TRADING_AGENT_GROUPS.map((g) => (
        <div key={g} className="toffice__room">
          <h3 className="tagents__title">{g}</h3>
          <ul className="workshop__floor">
            {desks
              .filter((d) => d.group === g)
              .map((d) => (
                <li key={d.id}>
                  <button type="button" className={`desk sig--${SIGNAL[d.status]}`} aria-expanded={open === d.id} aria-label={`${d.name}: ${d.text}`} onClick={() => setOpen(open === d.id ? undefined : d.id)}>
                    <Bot status={d.status} glyph={GLYPH[d.id]} />
                    <span className="desk__name">{d.name.replace(/ Agent$/, '')}</span>
                    <span className="desk__status">
                      <span className="sig-dot" aria-hidden="true" /> {d.text}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
          {picked?.group === g && (
            <p className="toffice__about" role="status">
              <strong>{picked.name.replace(/ Agent$/, '')}:</strong> {SIMPLE[picked.id]} {last(picked.id) && <span className="muted">Laatste bericht: {last(picked.id)!.summary}</span>}
            </p>
          )}
        </div>
      ))}
    </section>
  );
}

/** The way to real money, with what is done and what is not. There is no switch here on purpose. */
export function RoadToReal({ version }: { version: string }) {
  const trades = useApi(() => api.botTrades(), [version]);
  const closed: BotTrade[] = (Array.isArray(trades.data) ? trades.data : []).filter((t) => t.status === 'closed');
  const first = Math.min(...closed.map((t) => Date.parse(t.openedAt)));
  const days = closed.length ? Math.floor((Date.now() - first) / 86_400_000) : 0;
  const enough = closed.length >= PAPER_MIN_TRADES && days >= PAPER_MIN_DAYS;
  const profit = closed.reduce((n, t) => n + (t.pnl ?? 0), 0) > 0;
  const steps: { title: string; who: string; text: string; done: boolean }[] = [
    { title: 'Oefenen met nepgeld', who: 'bot', text: `${closed.length} van ${PAPER_MIN_TRADES} trades, ${days} van ${PAPER_MIN_DAYS} dagen.`, done: enough },
    { title: 'Winst na alle kosten', who: 'bot', text: enough ? (profit ? 'Het oefenen leverde na kosten winst op.' : 'Nog niet: het oefenen kostte geld.') : 'Dat weten we pas na genoeg trades.', done: enough && profit },
    { title: 'Tradovate klaarmaken', who: 'jij', text: 'Echte rekening met minstens $ 1.000 en API Access, $ 25 per maand. Doe dit pas als stap 1 en 2 gelukt zijn.', done: false },
    { title: 'Koppeling testen', who: 'Claude', text: 'Eerst op de demo-omgeving van Tradovate, met stop-loss en noodstop.', done: false },
    { title: 'Echt budget instellen', who: 'jij', text: 'Jij kiest het bedrag en geeft apart toestemming. Tot dan blijft dit op slot.', done: false },
  ];
  return (
    <Panel title="Route naar echt geld" actions={<Chip>op slot</Chip>}>
      {trades.error && <ErrorState error={trades.error} onRetry={trades.reload} />}
      <ol className="troad">
        {steps.map((s) => (
          <li key={s.title} className={s.done ? 'is-done' : ''}>
            <strong>{s.title}</strong> <span className="muted small">({s.done ? 'klaar' : s.who})</span>
            <span className="muted small">{s.text}</span>
          </li>
        ))}
      </ol>
      <p className="muted small">Ook als alles klopt kun je verliezen. Zet nooit geld in dat je niet kunt missen.</p>
    </Panel>
  );
}
