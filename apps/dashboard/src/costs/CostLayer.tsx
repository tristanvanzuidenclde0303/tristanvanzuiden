import { useEffect, useRef, useState } from 'react';
import { PRODUCTION_MODE_LABELS, eur, type CostPlan } from '@sbos/types';
import { Button } from '@sbos/ui';
import { FREE_EVENT, setCostAsker, type CostAnswer } from './ask';
import './costs.css';

interface Question {
  cost: CostPlan;
  why: string;
  answer: (a: CostAnswer | undefined) => void;
}

const nl = (n: number) => n.toLocaleString('nl-NL');
const range = ([a, b]: [number, number]) => (b === 0 ? 'geen' : a === b ? nl(a) : `${nl(a)} tot ${nl(b)}`);
const seconds = (n: number) => (n ? `ongeveer ${nl(Math.round(n))} seconden` : 'geen');

/** Shows the costs of every paid action before it starts, and a small line for what is free. One place for the whole app. */
export function CostLayer() {
  const [queue, setQueue] = useState<Question[]>([]);
  const [free, setFree] = useState(false);
  useEffect(() => {
    setCostAsker(
      (cost, why) =>
        new Promise((resolve) => {
          const q: Question = { cost, why, answer: (a) => (setQueue((l) => l.filter((x) => x !== q)), resolve(a)) };
          setQueue((l) => [...l, q]);
        }),
    );
    return () => setCostAsker(undefined);
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = () => {
      setFree(true);
      clearTimeout(timer);
      timer = setTimeout(() => setFree(false), 2500);
    };
    window.addEventListener(FREE_EVENT, show);
    return () => (clearTimeout(timer), window.removeEventListener(FREE_EVENT, show));
  }, []);
  return (
    <>
      {queue[0] && <CostDialog key={`${queue[0].cost.mode}-${queue[0].cost.high}-${queue.length}`} question={queue[0]} />}
      <div className="cost-free" role="status">
        {free && <span>Verwachte kosten: €0,00</span>}
      </div>
    </>
  );
}

function CostDialog({ question: { cost, why, answer } }: { question: Question }) {
  const box = useRef<HTMLDivElement>(null);
  const cancel = useRef(answer);
  cancel.current = answer;
  const money = (usd: number | undefined) => (usd === undefined ? 'geen limiet' : eur(usd, cost.eurPerUsd));
  const stopped = cost.unknown ?? cost.blocked;
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        cancel.current(undefined);
      }
      if (e.key !== 'Tab') return;
      const items = [...(box.current?.querySelectorAll<HTMLElement>('button, a[href]') ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const next = e.shiftKey ? at - 1 : at + 1;
      e.preventDefault();
      items[(next + items.length) % items.length]?.focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      opener?.focus?.();
    };
  }, []);
  const facts: [string, string][] = [
    ['Benodigde agents', cost.agentNames.join(', ') || 'geen'],
    ['Benodigde connectors', cost.connectors.join(', ') || 'geen'],
    ['Modus', PRODUCTION_MODE_LABELS[cost.mode].name],
    ['Geschatte tokens', range(cost.tokens)],
    ['Afbeeldingen', cost.images ? nl(cost.images) : 'geen'],
    ['Audiolengte', seconds(cost.audioSec)],
    ['Videolengte', seconds(cost.videoSec)],
    ['Huidig taakbudget', money(cost.taskLimit)],
    ['Resterend dagbudget', money(cost.dayLeft)],
    ['Resterend weekbudget', money(cost.weekLeft)],
    ['Resterend maandbudget', money(cost.monthLeft)],
  ];
  return (
    <div className="dialog-backdrop">
      <div ref={box} className="dialog cost-ask" role="dialog" aria-modal="true" aria-labelledby="cost-title" tabIndex={-1}>
        <h2 id="cost-title">Wat gaat dit kosten?</h2>
        <p className="cost-ask__task">{cost.action}</p>
        {!cost.unknown && (
          <dl className="cost-ask__sum">
            <div>
              <dt>Verwachte kosten</dt>
              <dd>
                {money(cost.low)} tot {money(cost.high)}
              </dd>
            </div>
            <div>
              <dt>Maximale kosten</dt>
              <dd>{money(cost.high)}</dd>
            </div>
          </dl>
        )}
        {stopped ? (
          <p className="cost-ask__warn" role="alert">
            {stopped}
          </p>
        ) : (
          cost.overLimit && (
            <p className="cost-ask__warn" role="alert">
              Let op: de maximale schatting ligt boven de taaklimiet.
            </p>
          )
        )}
        <dl className="cost-ask__facts">
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {cost.lines.length > 0 && (
          <details>
            <summary>Waar het naartoe gaat</summary>
            <ul className="cost-ask__lines">
              {cost.lines.map((l, i) => (
                <li key={i}>
                  <span>{l.label}</span>
                  <span>{l.high ? `${money(l.low)} tot ${money(l.high)}` : 'gratis'}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {cost.warnings.map((w) => (
          <p key={w} className="small muted">
            {w}
          </p>
        ))}
        {!stopped && !cost.overLimit && !why.startsWith('Dit kost ongeveer') && <p className="small">{why}</p>}
        <div className="cost-ask__actions">
          {!stopped && !cost.overLimit && (
            <Button variant="primary" onClick={() => answer({ ok: cost.high, mode: cost.mode })}>
              Akkoord, starten
            </Button>
          )}
          {cost.cheaper && (
            <Button variant={cost.overLimit || stopped ? 'primary' : 'default'} onClick={() => answer({ mode: cost.cheaper!.mode })}>
              Goedkopere modus gebruiken (tot {money(cost.cheaper.high)})
            </Button>
          )}
          {!stopped && cost.overLimit && <Button onClick={() => answer({ ok: cost.high, mode: cost.mode, once: true })}>Eenmalig goedkeuren</Button>}
          <Button onClick={() => answer(undefined)}>Opdracht annuleren</Button>
        </div>
        {stopped && (
          <p className="small">
            <a href={cost.unknown ? '#/settings' : '#/costs'} onClick={() => answer(undefined)}>
              {cost.unknown ? 'Naar Settings, connectors' : 'Naar Kosten, limieten'}
            </a>
          </p>
        )}
      </div>
    </div>
  );
}
