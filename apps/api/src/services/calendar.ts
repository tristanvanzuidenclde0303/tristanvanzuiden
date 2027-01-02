import ICAL from 'ical.js';
import type { CalendarEvent, CalendarFeedConfig, CalendarFeedStatus, CalendarView } from '@sbos/types';

export type { CalendarEvent, CalendarFeedConfig, CalendarFeedStatus, CalendarView };





/** Reads GOOGLE_CALENDAR_ICS_URLS, ICLOUD_CALENDAR_ICS_URLS and CALENDAR_ICS_URLS (space separated; optional "Naam|" before a link). */
export function calendarFeedsFromEnv(env: Record<string, string | undefined>): CalendarFeedConfig[] {
  const out: CalendarFeedConfig[] = [];
  const read = (value: string | undefined, kind: CalendarFeedConfig['kind'], fallback: string) => {
    const parts = (value ?? '').split(/\s+/).filter(Boolean);
    parts.forEach((part, i) => {
      const [maybeLabel, ...rest] = part.split('|');
      const url = (rest.length ? rest.join('|') : maybeLabel).replace(/^webcal:\/\//i, 'https://');
      if (!/^https:\/\//i.test(url)) return;
      const label = rest.length ? decodeURIComponent(maybeLabel) : parts.length > 1 ? `${fallback} ${i + 1}` : fallback;
      out.push({ label, kind, url });
    });
  };
  read(env.GOOGLE_CALENDAR_ICS_URLS, 'google', 'Google Agenda');
  read(env.ICLOUD_CALENDAR_ICS_URLS, 'icloud', 'Apple Agenda');
  read(env.CALENDAR_ICS_URLS, 'ics', 'Agenda');
  return out;
}

const DAY = 24 * 60 * 60 * 1000;

export class CalendarService {
  private cache = new Map<string, { at: number; text: string }>();
  private readonly fetchImpl: typeof fetch;

  constructor(
    private readonly deps: {
      feeds: CalendarFeedConfig[];
      now: () => Date;
      fetchImpl?: typeof fetch;
      /** How long a downloaded feed is reused. */
      cacheMs?: number;
      demo?: boolean;
    },
  ) {
    this.fetchImpl = deps.fetchImpl ?? fetch;
  }

  get configured(): boolean {
    return this.deps.feeds.length > 0;
  }

  async view(days = 7, refresh = false): Promise<CalendarView> {
    const now = this.deps.now();
    const from = new Date(now);
    from.setHours(0, 0, 0, 0);
    const to = new Date(from.getTime() + Math.min(Math.max(days, 1), 60) * DAY);
    const feeds: CalendarFeedStatus[] = [];
    const events: CalendarEvent[] = [];
    await Promise.all(
      this.deps.feeds.map(async (feed) => {
        const checkedAt = new Date().toISOString();
        try {
          const text = await this.download(feed, refresh);
          const found = parseEvents(text, feed, from, to);
          events.push(...found);
          feeds.push({ label: feed.label, kind: feed.kind, state: 'connected', detail: `Verbonden (alleen lezen) — ${found.length} afspraken in deze periode`, events: found.length, checkedAt });
        } catch (err) {
          feeds.push({ label: feed.label, kind: feed.kind, state: 'error', detail: (err as Error).message, events: 0, checkedAt });
        }
      }),
    );
    // Per day: all-day items first, then by time (all-day dates have no time part).
    const day = (e: CalendarEvent) => (e.allDay ? e.start : localDate(new Date(e.start)));
    events.sort((a, b) => day(a).localeCompare(day(b)) || Number(b.allDay) - Number(a.allDay) || a.start.localeCompare(b.start));
    feeds.sort((a, b) => a.label.localeCompare(b.label));
    return { configured: this.configured, feeds, events, from: from.toISOString(), to: to.toISOString(), origin: this.deps.demo ? 'demo' : 'user' };
  }

  private async download(feed: CalendarFeedConfig, refresh: boolean): Promise<string> {
    const hit = this.cache.get(feed.url);
    if (!refresh && hit && Date.now() - hit.at < (this.deps.cacheMs ?? 10 * 60 * 1000)) return hit.text;
    let res: Response;
    try {
      res = await this.fetchImpl(feed.url, { headers: { accept: 'text/calendar' }, signal: AbortSignal.timeout(15_000), redirect: 'follow' });
    } catch {
      // Never echo the link: it is the key to the calendar.
      throw new Error(`"${feed.label}" is niet bereikbaar. Controleer je internetverbinding.`);
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) throw new Error(`"${feed.label}" weigert de link (HTTP ${res.status}). Kopieer de privé-agendalink opnieuw naar .env.`);
    if (!res.ok) throw new Error(`"${feed.label}" antwoordde met HTTP ${res.status}.`);
    const text = await res.text();
    if (!/BEGIN:VCALENDAR/i.test(text.slice(0, 2000))) throw new Error(`"${feed.label}" geeft geen agenda terug. Gebruik de iCal-link (eindigt meestal op .ics).`);
    this.cache.set(feed.url, { at: Date.now(), text });
    return text;
  }
}

/** Events between from and to, with repeating events expanded. */
export function parseEvents(text: string, feed: Pick<CalendarFeedConfig, 'label' | 'kind'>, from: Date, to: Date): CalendarEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  // Make the feed's own time zones known, so TZID times convert correctly.
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const vevents = root.getAllSubcomponents('vevent');
  // Changed single occurrences of a repeating event (RECURRENCE-ID) replace the original.
  const exceptions = new Map<string, InstanceType<typeof ICAL.Event>[]>();
  const masters: InstanceType<typeof ICAL.Event>[] = [];
  for (const v of vevents) {
    const ev = new ICAL.Event(v);
    if (ev.isRecurrenceException()) {
      const list = exceptions.get(ev.uid) ?? [];
      list.push(ev);
      exceptions.set(ev.uid, list);
    } else masters.push(ev);
  }
  const out: CalendarEvent[] = [];
  const fromT = from.getTime();
  const toT = to.getTime();
  const push = (ev: InstanceType<typeof ICAL.Event>, start: InstanceType<typeof ICAL.Time>, end: InstanceType<typeof ICAL.Time>) => {
    const s = start.toJSDate().getTime();
    const e = end.toJSDate().getTime();
    if (e <= fromT || s >= toT) return;
    if (String(ev.component.getFirstPropertyValue('status') ?? '').toUpperCase() === 'CANCELLED') return;
    out.push({
      id: `${ev.uid}@${start.toString()}`,
      title: ev.summary?.trim() || '(geen titel)',
      start: start.isDate ? dateOnly(start) : new Date(s).toISOString(),
      end: end.isDate ? dateOnly(end) : new Date(e).toISOString(),
      allDay: start.isDate,
      location: ev.location?.trim() || undefined,
      calendar: feed.label,
      kind: feed.kind as CalendarEvent['kind'],
    });
  };
  for (const ev of masters) {
    for (const ex of exceptions.get(ev.uid) ?? []) ev.relateException(ex);
    if (!ev.isRecurring()) {
      push(ev, ev.startDate, ev.endDate ?? ev.startDate);
      continue;
    }
    const it = ev.iterator();
    let guard = 0;
    for (let next = it.next(); next && guard < 5000; next = it.next(), guard++) {
      if (next.toJSDate().getTime() >= toT) break;
      const d = ev.getOccurrenceDetails(next);
      push(d.item, d.startDate, d.endDate);
    }
  }
  return out;
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dateOnly(t: InstanceType<typeof ICAL.Time>): string {
  return `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;
}
