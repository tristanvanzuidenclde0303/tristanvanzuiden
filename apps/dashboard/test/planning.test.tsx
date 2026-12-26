import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EndOfDay } from '../src/planning/EndOfDay';
import { WeekPlanning } from '../src/planning/WeekPlanning';

const task = (id: string, title: string, state = 'open') => ({ id, title, group: 'Toelaters', day: 3, versions: ['normaal', 'vakantie'], order: 1, state });
const days = Array.from({ length: 7 }, (_, i) => ({ date: `2026-12-${21 + i}`, weekday: i + 1, version: 'vakantie', reviewed: false, tasks: i === 2 ? [task('a', 'Kleding regelen'), task('b', 'Ouders bellen', 'done')] : [] }));
const calls: { method: string; url: string; body?: unknown }[] = [];
beforeEach(() => {
  calls.length = 0;
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method && init.method !== 'GET') calls.push({ method: init.method, url, body: init.body && JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ today: '2026-12-23', settings: { askAt: '17:00', holidayUntil: '2027-01-03' }, days, ask: days[2] }));
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('week planning page', () => {
  it('ticks off a task and adds one for this day only', async () => {
    render(<WeekPlanning />);
    fireEvent.click(await screen.findByLabelText('Kleding regelen'));
    await waitFor(() => expect(calls[0]).toEqual({ method: 'POST', url: '/api/planning/days/2026-12-23/tasks/a', body: { state: 'done' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Taak toevoegen' }));
    fireEvent.change(screen.getByLabelText('Wat moet er gebeuren?'), { target: { value: 'Bidons kopen' } });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Opslaan' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    await waitFor(() => expect(calls[1]?.body).toEqual({ title: 'Bidons kopen', group: 'Overig', day: 3, date: '2026-12-23', versions: ['normaal', 'vakantie'] }));
  });

  it('asks at the end of the day only about what is open, and waits when you say later', async () => {
    render(<EndOfDay />);
    expect(await screen.findByRole('dialog', { name: /Heb je dit vandaag gedaan/ })).toBeTruthy();
    expect(screen.queryByText('Ouders bellen')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ja, gedaan: Kleding regelen' }));
    await waitFor(() => expect(calls[0]?.body).toEqual({ state: 'done' }));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Alles gedaan' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Alles gedaan' }));
    await waitFor(() => expect(calls[1]).toEqual({ method: 'POST', url: '/api/planning/days/2026-12-23/finish', body: { rest: 'done' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Vraag het over 30 minuten' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
