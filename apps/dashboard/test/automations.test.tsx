import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Automations } from '../src/sections/Automations';
import { NightShift } from '../src/sections/NightShift';

const automation = {
  id: 'daily-briefing',
  agentId: 'work',
  name: 'Dagelijkse briefing',
  description: 'Briefing als concept.',
  schedule: { time: '07:00' },
  enabled: true,
  draftsOnly: true,
  tools: [],
  nextRunAt: '2026-12-18T06:00:00.000Z',
};
const research = {
  id: 'scheduled-research',
  agentId: 'research',
  name: 'Geplande research',
  description: 'Voorstel met onderzoeksvragen.',
  schedule: { time: '08:00', weekdays: [5] },
  enabled: false,
  draftsOnly: true,
  tools: [],
  configurable: ['topics'],
  settings: { topics: ['AI-video'] },
};
const researchRun = {
  id: 'run2',
  automationId: 'scheduled-research',
  startedAt: '2026-12-17T08:00:00.000Z',
  status: 'ok',
  createdDrafts: ['n2'],
  drafts: [{ id: 'n2', title: 'Researchvoorstel 2026-12-17', section: 'brain', status: 'draft', proposals: ['Wat is er nieuw rond "AI-video"?'] }],
  summary: '1 onderzoeksvragen voorgesteld, niets gezocht',
};
const run = {
  id: 'run1',
  automationId: 'daily-briefing',
  trigger: 'catch_up',
  startedAt: '2026-12-17T08:15:00.000Z',
  status: 'ok',
  createdDrafts: ['n1', 'c1'],
  drafts: [
    { id: 'n1', title: 'Briefing 2026-12-17', section: 'brain', status: 'draft' },
    { id: 'c1', title: 'Post over routine', section: 'content', status: 'draft' },
  ],
  summary: '3 focuspunten',
};

let night = { paused: false, videoJobs: [] as unknown[] };

function setup(scheduler: { running: boolean; enabled: boolean; fromEnv: boolean; problems?: string[] } = { running: false, enabled: false, fromEnv: false }, withResearch = false, report?: unknown, nightShift = false) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/automations') return json(withResearch ? { automations: [automation, research], runs: [run, researchRun], scheduler } : { automations: [automation], runs: [run], scheduler });
      if (url === '/api/agents') return json([{ id: 'work', name: 'Work Agent' }, { id: 'research', name: 'Research Agent' }]);
      if (url === '/api/research') return json({ status: 'pending_approval', approvalId: 'apr1', logId: 'l1' });
      if (url === '/api/automations/scheduler') return json({ ...scheduler, running: true, enabled: true });
      if (url === '/api/usage') return json({ today: { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 }, settings: { paused: night.paused } });
      if (url === '/api/video/jobs') return json(night.videoJobs);
      if (url.endsWith('/cancel')) return json({ id: 'v1', status: 'cancelled' });
      if (url === '/api/night-shift/report') return json(report ?? { since: '2026-12-16T17:00:00.000Z', generatedAt: '2026-12-17T07:00:00.000Z', paused: false, scheduler: { running: false, enabled: 0 }, runs: [], agents: [], drafts: [], videosReady: [], rendersRunning: 0, errors: [], approvalsPending: 0, costUsd: 0, costKnown: true, modelCalls: 0 });
      return json({ id: 'n1', status: 'open' });
    }),
  );
  const navigate = vi.fn();
  const Page = nightShift ? NightShift : Automations;
  render(<Page health={undefined} mode="live" status={{} as never} navigate={navigate} />);
  return { calls, navigate };
}

afterEach(() => {
  vi.unstubAllGlobals();
  night = { paused: false, videoJobs: [] };
  localStorage.removeItem('sbos:automations-hidden');
});

describe('Automations', () => {
  it('says what a job sends, and that it waits for the planner', async () => {
    setup();
    expect(await screen.findByText('Niets: werkt alleen met je eigen gegevens op deze computer.')).toBeTruthy();
    expect(screen.getByText('pas als de planner aan staat')).toBeTruthy();
    expect(screen.getByText('2 concept(en) wachten op jou')).toBeTruthy();
    expect(screen.getByText('ingehaald')).toBeTruthy();
  });

  it('turns the planner on', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Planner aanzetten' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/automations/scheduler')?.body).toEqual({ enabled: true }));
  });

  it('keeps a note draft; content drafts go to Content Studio', async () => {
    const { calls, navigate } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Behouden' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/automations/runs/run1/drafts/n1')?.body).toEqual({ keep: true }));
    expect(screen.getAllByRole('button', { name: 'Behouden' })).toHaveLength(1);
    expect(screen.getByText('beoordelen in Content Studio')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Post over routine' }));
    expect(navigate).toHaveBeenCalledWith('content', 'c1');
  });

  it('hides the planner switch when the planner is on via .env', async () => {
    setup({ running: true, enabled: false, fromEnv: true });
    expect(await screen.findByText('aangezet via AUTOMATIONS_ENABLED')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Planner/ })).toBeNull();
  });

  it('always shows the six things an automation never does', async () => {
    setup();
    const never = screen.getByRole('region', { name: 'Wat een automation nooit doet' });
    for (const label of ['traden', 'publiceren of versturen', 'verwijderen', 'betalen', 'pushen', 'accounts wijzigen']) expect(within(never).getByText(label)).toBeTruthy();
    expect(await screen.findByText('alleen je eigen gegevens lezen en een conceptnotitie maken')).toBeTruthy();
  });

  it('"Alles uitzetten" stops the planner and every automation', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Alles uitzetten' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/automations/stop-all')).toBe(true));
  });

  it('shows a blocked safety check and disables the planner', async () => {
    setup({ running: false, enabled: false, fromEnv: false, problems: ['content.draft vraagt om goedkeuring.'] });
    expect((await screen.findByRole('alert')).textContent).toMatch(/veiligheidscontrole: content.draft/);
    expect((screen.getByRole('button', { name: 'Planner aanzetten' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('groups jobs per agent and sends a research proposal to the Approval Center only on your click', async () => {
    const { calls } = setup(undefined, true);
    expect(await screen.findByRole('heading', { name: /Research Agent/ })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /Work Agent/ })).toBeTruthy();
    expect((screen.getByLabelText(/Onderwerpen/) as HTMLTextAreaElement).value).toBe('AI-video');
    expect(calls.some((c) => c.url === '/api/research')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Ter goedkeuring aanbieden' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/research')?.body).toEqual({ question: 'Wat is er nieuw rond "AI-video"?', purpose: 'general' }));
    expect(await screen.findByRole('button', { name: 'Naar goedkeuringen' })).toBeTruthy();
  });

  it('shows a morning report, what it may do at night, and cost and sources per job', async () => {
    const report = { since: '2026-12-16T17:00:00.000Z', generatedAt: '2026-12-17T07:00:00.000Z', paused: true, pausedAt: '2026-12-17T06:00:00.000Z', scheduler: { running: true, enabled: 1 }, runs: [{ id: 'r1', automationId: 'daily-briefing', name: 'Dagelijkse briefing', agentId: 'work', status: 'error', startedAt: '2026-12-17T06:00:00.000Z', summary: '', error: 'kapot', drafts: 0, sources: ['taken'] }], agents: ['work'], drafts: [], videosReady: [{ id: 'v', name: 'Testvideo', stage: 'goedgekeurd' }], rendersRunning: 1, errors: ['Dagelijkse briefing: kapot'], approvalsPending: 2, costUsd: 0.12, costKnown: true, modelCalls: 3 };
    setup(undefined, false, report, true);
    expect(await screen.findByRole('heading', { name: 'Ochtendrapport' })).toBeTruthy();
    expect(screen.getByText(/Alles staat op pauze/).textContent).toMatch(/1 render\(s\) lopen nog en mogen afmaken/);
    expect(screen.getByText('Dagelijkse briefing: kapot')).toBeTruthy();
    expect(screen.getByText('$0.12')).toBeTruthy();
    expect(screen.getByRole('button', { name: '2 goedkeuring(en) bekijken' })).toBeTruthy();
    const rules = screen.getByRole('region', { name: 'Wat een automation nooit doet' });
    expect(within(rules).getByText('Mag ’s nachts')).toBeTruthy();
    expect(within(rules).getByText('externe berichten sturen')).toBeTruthy();
  });
});

describe('Automations: hide without deleting', () => {
  it('hides a switched-off automation and brings it back; one that is on cannot be hidden', async () => {
    const { calls } = setup(undefined, true);
    const hideOn = await screen.findByRole('button', { name: 'Verberg Dagelijkse briefing' });
    expect(hideOn).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Verberg Geplande research' }));
    expect(screen.queryByRole('heading', { name: 'Geplande research' })).toBeNull();
    expect(screen.getByText('Verborgen (1)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Geplande research weer tonen' }));
    expect(await screen.findByRole('button', { name: 'Verberg Geplande research' })).toBeInTheDocument();
    // nothing was deleted on the server
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
  });
});

describe('Night Shift: pause and renders', () => {
  it('says clearly that everything is paused, and lets you cancel a render that is still running', async () => {
    night = { paused: true, videoJobs: [{ id: 'v1', title: 'Render: Intro', status: 'processing', progress: 40 }, { id: 'v2', title: 'Render: Oud', status: 'completed', progress: 100 }] };
    const { calls } = setup(undefined, false, undefined, true);
    expect(await screen.findByText(/Alles staat op pauze\./)).toBeInTheDocument();
    expect(await screen.findByText(/Een render die al loopt maakt zich af/)).toBeInTheDocument();
    const renders = screen.getByRole('region', { name: 'Renders' });
    expect(within(renders).queryByText('Render: Oud')).toBeNull();
    fireEvent.click(within(renders).getByRole('button', { name: 'Annuleer Render: Intro' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/video/jobs/v1/cancel')).toBe(true));
  });

  it('never starts a render itself, and says so', async () => {
    setup(undefined, false, undefined, true);
    const renders = await screen.findByRole('region', { name: 'Renders' });
    expect(within(renders).getByText(/Night Shift start er nooit zelf een/)).toBeInTheDocument();
    expect(await within(renders).findByText('Er loopt nu geen render.')).toBeInTheDocument();
    expect(screen.queryByText(/Alles staat op pauze/)).toBeNull();
  });
});
