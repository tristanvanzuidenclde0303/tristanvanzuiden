import type { CalendarEvent, CalendarView } from '@sbos/types';
import { ErrorState, LoadingState, OriginBadge } from '@sbos/ui';
import { api } from '../api';
import { useApi } from '../useApi';

const dayKey = (e: CalendarEvent) => (e.allDay ? e.start : localDay(new Date(e.start)));
const localDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const time = (iso: string) => new Date(iso).toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' });

function dayLabel(key: string, today: string, tomorrow: string): string {
  if (key === today) return 'Vandaag';
  if (key === tomorrow) return 'Morgen';
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Tolerates an unexpected answer (an older API, a proxy page) instead of crashing the home page. */
function asView(v: CalendarView): CalendarView {
  return v && typeof v === 'object' && Array.isArray(v.feeds) && Array.isArray(v.events) ? v : { configured: false, feeds: [], events: [], from: '', to: '', origin: 'user' };
}

export { asView as asCalendarView };

/** The next seven days from your own calendars, read-only. */
export function AgendaCard() {
  const cal = useApi(() => api.calendar(7).then(asView), [], 10 * 60 * 1000);
  const now = new Date();
  const today = localDay(now);
  const tomorrow = localDay(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  const upcoming = (cal.data?.events ?? []).filter((e) => e.allDay || new Date(e.end) > now);
  const days = new Map<string, CalendarEvent[]>();
  for (const e of upcoming.slice(0, 12)) days.set(dayKey(e), [...(days.get(dayKey(e)) ?? []), e]);
  const broken = cal.data?.feeds.filter((f) => f.state === 'error') ?? [];

  return (
    <section className="glass side-card" aria-labelledby="agenda-title">
      <h2 id="agenda-title" className="home__heading">
        Agenda {cal.data?.configured && <OriginBadge origin={cal.data.origin} detail={cal.data.feeds.map((f) => f.label).join(', ')} />}
      </h2>
      {cal.loading && <LoadingState label="Agenda laden" />}
      {cal.error && !cal.data && <ErrorState error={cal.error} onRetry={cal.reload} />}
      {cal.data && !cal.data.configured && <p className="muted small">Nog geen agenda gekoppeld. Zet de privé-agendalink van Google of Apple in .env (zie Instellingen → Agenda).</p>}
      {broken.map((f) => (
        <p key={f.label} className="error small">
          {f.detail}
        </p>
      ))}
      {cal.data?.configured && upcoming.length === 0 && !broken.length && <p className="muted small">Geen afspraken in de komende 7 dagen.</p>}
      {[...days].map(([key, events]) => (
        <div key={key} className="agenda-day">
          <h3 className="agenda-day__label small">{dayLabel(key, today, tomorrow)}</h3>
          <ul className="side-list">
            {events.map((e) => (
              <li key={e.id} className="side-list__row agenda-event">
                <span className="mono small agenda-event__time">{e.allDay ? 'hele dag' : `${time(e.start)}–${time(e.end)}`}</span>
                <span className="agenda-event__title">
                  {e.title}
                  {e.location && <span className="muted small"> · {e.location}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
