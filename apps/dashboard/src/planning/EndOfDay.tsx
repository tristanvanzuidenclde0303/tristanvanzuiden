import { useEffect, useRef, useState } from 'react';
import { WEEKDAYS, type WeekTaskState } from '@sbos/types';
import { Button, ErrorState } from '@sbos/ui';
import { api } from '../api';
import { useAction, useApi } from '../useApi';
import { PLANNING_CHANGED, openTasks, planningChanged } from './WeekPlanning';
import './planning.css';

const LATER = 'sbos:planning-later';
const LATER_MS = 30 * 60_000;

/** Asks at the end of the day what you did. Lives in the app shell, so it finds you on every page. */
export function EndOfDay() {
  const plan = useApi(() => api.planning(), [], 60_000);
  const [later, setLater] = useState(() => Number(sessionStorage.getItem(LATER) ?? 0));
  const act = useAction(async (fn: () => Promise<unknown>) => (await fn(), planningChanged()));
  const box = useRef<HTMLDivElement>(null);
  const { reload } = plan;
  useEffect(() => {
    window.addEventListener(PLANNING_CHANGED, reload);
    return () => window.removeEventListener(PLANNING_CHANGED, reload);
  }, [reload]);
  const ask = plan.data?.ask;
  const show = !!ask && Date.now() >= later;
  useEffect(() => {
    if (!show) return;
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => before?.focus?.();
  }, [show]);
  if (!ask || !show) return null;

  const open = openTasks(ask);
  const today = ask.date === plan.data!.today;
  const set = (id: string, state: WeekTaskState) => act.run(() => api.setWeekTask(ask.date, id, state));
  const wait = () => {
    const until = Date.now() + LATER_MS;
    sessionStorage.setItem(LATER, String(until));
    setLater(until);
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') return wait();
    if (e.key !== 'Tab') return;
    const list = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const [first, last] = [list[0], list.at(-1)!];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === box.current)) (e.preventDefault(), last.focus());
    else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
  };
  return (
    <div className="dialog-backdrop">
      <div ref={box} className="dialog wplan__ask" role="dialog" aria-modal="true" aria-labelledby="ask-title" tabIndex={-1} onKeyDown={keys}>
        <h2 id="ask-title">{open.length ? `Heb je dit ${today ? 'vandaag' : `${WEEKDAYS[ask.weekday - 1].toLowerCase()}`} gedaan, boss?` : 'Alles is klaar. Goed gewerkt, boss!'}</h2>
        <p className="muted small">
          {ask.tasks.length - open.length} van {ask.tasks.length} taken zijn al bijgewerkt.
        </p>
        {act.error && <ErrorState error={act.error} />}
        {open.length > 0 && (
          <ul className="wplan__asklist">
            {open.map((t) => (
              <li key={t.id}>
                <span>
                  {t.title} <small className="muted">{t.group}</small>
                </span>
                <span className="wplan__answers">
                  <Button small variant="approve" disabled={act.busy} aria-label={`Ja, gedaan: ${t.title}`} onClick={() => void set(t.id, 'done')}>
                    Ja
                  </Button>
                  <Button small disabled={act.busy} aria-label={`Volgende werkdag: ${t.title}`} onClick={() => void set(t.id, 'moved')}>
                    Later
                  </Button>
                  <Button small disabled={act.busy} aria-label={`Niet nodig: ${t.title}`} onClick={() => void set(t.id, 'skipped')}>
                    Niet nodig
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="wplan__menu">
          {open.length ? (
            <>
              <Button variant="approve" disabled={act.busy} onClick={() => void act.run(() => api.finishDay(ask.date, 'done'))}>
                Alles gedaan
              </Button>
              <Button variant="primary" disabled={act.busy} onClick={() => void act.run(() => api.finishDay(ask.date, 'moved'))}>
                Rest naar volgende werkdag
              </Button>
              <Button disabled={act.busy} onClick={() => void act.run(() => api.finishDay(ask.date, 'skipped'))}>
                Rest hoeft niet
              </Button>
            </>
          ) : (
            <Button variant="primary" disabled={act.busy} onClick={() => void act.run(() => api.finishDay(ask.date, 'skipped'))}>
              Dag afronden
            </Button>
          )}
          <Button onClick={wait}>Vraag het over 30 minuten</Button>
        </div>
      </div>
    </div>
  );
}
