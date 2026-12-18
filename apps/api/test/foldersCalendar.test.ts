import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ModelProvider } from '@sbos/providers';
import { BrainStore } from '../src/store/BrainStore';
import { MemoryBlobStore } from '../src/store/BlobStore';
import { LibraryService } from '../src/services/library';
import { FolderSyncService } from '../src/services/folders';
import { CalendarService, calendarFeedsFromEnv, parseEvents } from '../src/services/calendar';
import { startServer } from './helpers';

function setup() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'sbos-home-')));
  const docs = join(home, 'Documents');
  mkdirSync(join(docs, 'werk'), { recursive: true });
  mkdirSync(join(docs, 'node_modules', 'x'), { recursive: true });
  mkdirSync(join(home, 'Code', 'app'), { recursive: true });
  const store = new BrainStore(':memory:', () => new Date('2026-12-18T10:00:00Z'));
  const blobs = new MemoryBlobStore();
  const library = new LibraryService({ store, blobs, model: {} as ModelProvider, now: () => new Date(), demo: false });
  const folders = new FolderSyncService({ store, blobs, library, now: () => new Date(), maxBytes: 1024 * 1024, exclude: [join(home, 'Code', 'app')], home });
  return { home, docs, store, library, folders, done: () => rmSync(home, { recursive: true, force: true }) };
}

describe('linked folders', () => {
  it('reads readable files into the library, updates changed ones and drops removed ones, without touching the disk', () => {
    const { docs, library, folders, done } = setup();
    writeFileSync(join(docs, 'plan.md'), '# Plan\nDe lancering is op 3 maart.');
    writeFileSync(join(docs, 'werk', 'notities.txt'), 'Klant Jansen wil een offerte.');
    writeFileSync(join(docs, 'foto.jpg'), 'binary');
    writeFileSync(join(docs, '.verborgen.txt'), 'geheim');
    writeFileSync(join(docs, 'node_modules', 'x', 'readme.md'), 'dependency');

    const link = folders.link(docs, 'Documenten');
    let synced = folders.sync(link.id);
    expect(synced).toMatchObject({ added: 2, updated: 0, removed: 0, files: 2 });
    expect(synced.error).toBeUndefined();
    const items = library.list({ q: 'lancering' });
    expect(items).toHaveLength(1);
    expect(items[0].entity.source.detail).toBe('map Documenten');
    expect(items[0].entity.tags).toContain('map:documenten');
    expect(library.list().map((i) => i.entity.title).sort()).toEqual(['plan.md', 'werk / notities.txt']);

    // Unchanged: nothing happens.
    expect(folders.sync(link.id)).toMatchObject({ added: 0, updated: 0, removed: 0 });

    writeFileSync(join(docs, 'plan.md'), '# Plan\nDe lancering is verschoven naar 10 maart.');
    utimesSync(join(docs, 'plan.md'), new Date(), new Date(Date.now() + 5000));
    rmSync(join(docs, 'werk', 'notities.txt'));
    synced = folders.sync(link.id);
    expect(synced).toMatchObject({ added: 0, updated: 1, removed: 1, files: 1 });
    expect(library.list({ q: 'verschoven' })).toHaveLength(1);
    done();
  });

  it('refuses the home folder, folders outside it, overlapping links and excluded folders are skipped', () => {
    const { home, docs, folders, done } = setup();
    expect(() => folders.link(home)).toThrow(/thuismap/);
    expect(() => folders.link('/etc')).toThrow();
    expect(() => folders.link('relatief/pad')).toThrow(/volledige pad/);
    folders.link(docs);
    expect(() => folders.link(join(docs, 'werk'))).toThrow(/overlapt/);
    writeFileSync(join(home, 'Code', 'app', 'secret.md'), 'app code');
    writeFileSync(join(home, 'Code', 'idee.md'), 'Een idee');
    const code = folders.link(join(home, 'Code'));
    expect(folders.sync(code.id)).toMatchObject({ added: 1, files: 1 });
    done();
  });

  it('unlinking keeps the copies as ordinary files, or forgets them when asked', () => {
    const { docs, library, folders, done } = setup();
    writeFileSync(join(docs, 'a.md'), 'Alpha tekst');
    writeFileSync(join(docs, 'b.md'), 'Beta tekst');
    let link = folders.sync(folders.link(docs).id);
    folders.unlink(link.id, false);
    expect(library.list()).toHaveLength(2);
    expect(library.list()[0].entity.meta.linkedFolder).toBeUndefined();
    expect(folders.list()).toHaveLength(0);

    link = folders.sync(folders.link(docs).id);
    expect(link.files).toBe(2);
    expect(folders.unlink(link.id, true)).toEqual({ removed: 2 });
    expect(library.list()).toHaveLength(2); // the earlier, unlinked copies stay
    done();
  });

  it('names the reason when files cannot be read', () => {
    const { docs, folders, done } = setup();
    writeFileSync(join(docs, 'leesbaar.md'), 'Hallo');
    writeFileSync(join(docs, 'afgeschermd.md'), 'Geheim');
    chmodSync(join(docs, 'afgeschermd.md'), 0o000);
    const link = folders.sync(folders.link(docs).id);
    chmodSync(join(docs, 'afgeschermd.md'), 0o644);
    expect(link).toMatchObject({ added: 1, skipped: 1 });
    expect(link.skippedNote).toMatch(/1 mag macOS niet laten lezen/);
    done();
  });

  it('presets show Documents, Desktop and Google Drive with a hint when Drive is not installed', () => {
    const { folders, done } = setup();
    const presets = folders.presets();
    expect(presets.map((p) => p.label)).toEqual(['Documenten', 'Bureaublad', 'Google Drive']);
    expect(presets[0]).toMatchObject({ exists: true, linked: false });
    expect(presets[2]).toMatchObject({ exists: false });
    expect(presets[2].note).toMatch(/Google Drive voor desktop/);
    done();
  });

  it('is refused in Demo Mode', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const res = await ctx.call('POST', '/api/folders', { path: '~/Documents' });
    expect(res.status).toBe(409);
    await ctx.close();
  });
});

const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'PRODID:-//Test//NL',
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Amsterdam',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'END:STANDARD',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'END:DAYLIGHT',
  'END:VTIMEZONE',
  'BEGIN:VEVENT',
  'UID:standup',
  'DTSTART;TZID=Europe/Amsterdam:20261214T093000',
  'DTEND;TZID=Europe/Amsterdam:20261214T094500',
  'RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR',
  'EXDATE;TZID=Europe/Amsterdam:20261221T093000',
  'SUMMARY:Stand-up',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:standup',
  'RECURRENCE-ID;TZID=Europe/Amsterdam:20261223T093000',
  'DTSTART;TZID=Europe/Amsterdam:20261223T110000',
  'DTEND;TZID=Europe/Amsterdam:20261223T111500',
  'SUMMARY:Stand-up (later)',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:kerst',
  'DTSTART;VALUE=DATE:20261225',
  'DTEND;VALUE=DATE:20261226',
  'SUMMARY:Kerst',
  'LOCATION:Thuis',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'UID:afgezegd',
  'DTSTART:20261219T120000Z',
  'DTEND:20261219T130000Z',
  'STATUS:CANCELLED',
  'SUMMARY:Lunch',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n');

describe('calendar', () => {
  it('reads feed links from .env, turning webcal into https and accepting a name', () => {
    const feeds = calendarFeedsFromEnv({
      GOOGLE_CALENDAR_ICS_URLS: 'https://calendar.google.com/calendar/ical/a/private-x/basic.ics',
      ICLOUD_CALENDAR_ICS_URLS: 'Gezin|webcal://p01-caldav.icloud.com/published/2/abc Werk|webcal://p01-caldav.icloud.com/published/2/def',
      CALENDAR_ICS_URLS: 'http://insecure.example/feed.ics',
    });
    expect(feeds).toEqual([
      { label: 'Google Agenda', kind: 'google', url: 'https://calendar.google.com/calendar/ical/a/private-x/basic.ics' },
      { label: 'Gezin', kind: 'icloud', url: 'https://p01-caldav.icloud.com/published/2/abc' },
      { label: 'Werk', kind: 'icloud', url: 'https://p01-caldav.icloud.com/published/2/def' },
    ]);
  });

  it('expands repeating events in the time zone, applies exceptions and skips cancelled ones', () => {
    const events = parseEvents(ICS, { label: 'Google Agenda', kind: 'google' }, new Date('2026-12-18T00:00:00Z'), new Date('2026-12-26T00:00:00Z'));
    expect(events.map((e) => [e.title, e.start])).toEqual([
      ['Stand-up', '2026-12-18T08:30:00.000Z'],
      // 21 Dec is excluded; 23 Dec moved to 11:00.
      ['Stand-up (later)', '2026-12-23T10:00:00.000Z'],
      ['Stand-up', '2026-12-25T08:30:00.000Z'],
      ['Kerst', '2026-12-25'],
    ]);
    expect(events.find((e) => e.title === 'Kerst')).toMatchObject({ allDay: true, end: '2026-12-26', location: 'Thuis' });
    expect(events.some((e) => e.title === 'Lunch')).toBe(false);
  });

  it('shows each feed with its state, never the secret link, and caches downloads', async () => {
    let calls = 0;
    const fetchImpl = (async (url: string) => {
      calls++;
      if (String(url).includes('kapot')) return new Response('nope', { status: 404 });
      return new Response(ICS, { status: 200 });
    }) as unknown as typeof fetch;
    const service = new CalendarService({
      feeds: [
        { label: 'Google Agenda', kind: 'google', url: 'https://calendar.google.com/private-geheim/basic.ics' },
        { label: 'Apple Agenda', kind: 'icloud', url: 'https://p01-caldav.icloud.com/published/kapot' },
      ],
      now: () => new Date('2026-12-18T07:00:00Z'),
      fetchImpl,
    });
    const view = await service.view(8);
    expect(view.configured).toBe(true);
    expect(view.origin).toBe('user');
    expect(view.feeds).toEqual([
      expect.objectContaining({ label: 'Apple Agenda', state: 'error' }),
      expect.objectContaining({ label: 'Google Agenda', state: 'connected', events: 4 }),
    ]);
    expect(JSON.stringify(view)).not.toMatch(/private-geheim|published\/kapot/);
    expect(view.feeds[0].detail).toMatch(/HTTP 404/);
    expect(view.events.filter((e) => e.start.startsWith('2026-12-25')).map((e) => e.title)).toEqual(['Kerst', 'Stand-up']);
    await service.view(8);
    expect(calls).toBe(3); // the working feed came from the cache the second time
  });

  it('the API says when no calendar is set up', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const res = (await ctx.call('GET', '/api/calendar')).json;
    expect(res).toMatchObject({ configured: false, feeds: [], events: [] });
    await ctx.close();
  });
});
