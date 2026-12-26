import { createApp } from '../src/app';
import { WeekPlanningService } from '../src/services/weekPlanning';

const local = (day: string, time: string) => new Date(`${day}T${time}:00`);

describe('week planning', () => {
  let now = local('2026-12-23', '10:00'); // Wednesday
  let app: ReturnType<typeof createApp>;
  let plan: WeekPlanningService;
  const sent: string[] = [];
  const day = (date: string) => plan.view(date).days.find((d) => d.date === date)!;
  const titles = (date: string) => day(date).tasks.map((t) => t.title);
  beforeEach(() => {
    now = local('2026-12-23', '10:00');
    sent.length = 0;
    app = createApp({ env: {}, dbPath: ':memory:', now: () => now, mode: 'live' } as unknown as Parameters<typeof createApp>[0]);
    plan = new WeekPlanningService({ store: app.store, now: () => now, notify: (t) => sent.push(t) });
    const add = (title: string, d: number, versions: string[]) => plan.addTask({ title, group: 'g', day: d, versions });
    add('mail', 0, ['normaal', 'vakantie']);
    add('school', 3, ['normaal']);
    add('content', 3, ['vakantie']);
    add('training', 7, ['normaal']);
    plan.setSettings({ holidayUntil: '2027-01-03' });
  });
  afterEach(() => app.close());

  it('uses the holiday week until its last day and then the normal week by itself', () => {
    expect(titles('2026-12-23')).toEqual(['mail', 'content']);
    expect(titles('2026-12-27')).toEqual([]);
    expect(titles('2027-01-03')).toEqual([]);
    expect(titles('2027-01-06')).toEqual(['school']);
    expect(titles('2027-01-10')).toEqual(['training']);
    plan.setSettings({ holidayUntil: null });
    expect(titles('2026-12-23')).toEqual(['school']);
  });

  it('ticks off one day only, and takes an open task along to the next working day', () => {
    const [mail, content] = day('2026-12-23').tasks;
    plan.setState('2026-12-23', mail.id, 'done');
    expect(day('2026-12-24').tasks[0].state).toBe('open');
    plan.setState('2026-12-23', content.id, 'moved');
    expect(day('2026-12-24').tasks.at(-1)).toMatchObject({ title: 'content', from: '2026-12-23', state: 'open' });
    plan.setState('2026-12-23', content.id, 'open');
    expect(titles('2026-12-24')).toEqual(['mail']);
    expect(() => plan.setState('2026-12-24', content.id, 'done')).toThrow(/niet op die dag/);
  });

  it('skips the weekend when a task moves on Friday', () => {
    const t = plan.addTask({ title: 'los', group: 'g', day: 5, date: '2026-12-25', versions: ['normaal', 'vakantie'] });
    plan.setState('2026-12-25', t.id, 'moved');
    expect(titles('2026-12-28')).toContain('los');
    expect(titles('2027-01-01')).not.toContain('los');
  });

  it('asks once after the chosen time, and stops after your answer', () => {
    plan.remind();
    expect(plan.view().ask).toBeUndefined();
    now = local('2026-12-23', '17:00');
    plan.remind();
    plan.remind();
    expect(sent).toEqual(['Heb je alles gedaan vandaag? Er staan nog 2 taken open.']);
    expect(plan.view().ask?.date).toBe('2026-12-23');
    plan.finish('2026-12-23', 'moved');
    expect(plan.view().ask).toBeUndefined();
    expect(titles('2026-12-24')).toEqual(['mail', 'content']);
  });

  it('asks the next morning about a day you worked with but never closed', () => {
    now = local('2026-12-24', '09:00');
    expect(plan.view().ask).toBeUndefined();
    plan.setState('2026-12-23', day('2026-12-23').tasks[0].id, 'done');
    expect(plan.view().ask?.date).toBe('2026-12-23');
  });

  it('refuses broken input', () => {
    expect(() => plan.addTask({ title: '', group: 'g', day: 1, versions: ['normaal'] })).toThrow();
    expect(() => plan.setSettings({ askAt: '25:00' })).toThrow();
    expect(() => plan.updateTask('nee', { title: 'x' })).toThrow(/bestaat niet/);
  });
});
