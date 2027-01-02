import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AgentState, Orchestration } from '@sbos/types';
import { AgentsPage } from '../src/company/AgentsPage';

const at = '2026-12-21T10:00:00Z';
const zero = { calls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 };

const agent = (id: AgentState['id'], name: string, extra: Partial<AgentState> = {}): AgentState => ({
  id,
  name,
  role: `${name} rol`,
  description: `${name} beschrijving`,
  skills: [],
  tools: [],
  region: 'core',
  workspace: 'queue',
  never: ['doet niets zonder jou'],
  status: 'idle',
  paused: false,
  cost: { today: zero, month: zero },
  plan: [],
  tools_: [],
  activeSkills: [],
  missingSkills: [],
  queued: 0,
  sources: [],
  log: [],
  ...extra,
});

const agents: AgentState[] = [
  agent('jarvis', 'Jarvis', { role: 'Orchestrator: begrijpt, splitst op, wijst toe, bewaakt, voegt samen en rapporteert' }),
  agent('work', 'Work Agent', {
    status: 'working',
    activeJob: { id: 'j1', title: 'Weekplanning', agentId: 'work', priority: 'normal', status: 'running', progress: 50, updatedAt: at, step: 'Taken ophalen' },
    progress: 50,
    tools_: [
      { name: 'brain.today', state: 'local', needsApproval: false, external: false },
      { name: 'tasks.create', state: 'local', needsApproval: true, external: false },
    ],
    sources: [{ kind: 'memory', label: 'Je eigen Second Brain', detail: 'taken' }],
    lastResult: { jobId: 'j0', title: 'Gisteren', summary: 'Drie taken afgerond.', at, origin: 'user' },
    cost: { today: { calls: 2, inputTokens: 1000, outputTokens: 500, costUsd: 0.12 }, month: { calls: 9, inputTokens: 9000, outputTokens: 2000, costUsd: 1.5 } },
    plan: [
      { label: 'Taken ophalen', tool: 'brain.today', status: 'running', needsApproval: false },
      { label: 'Taken aanmaken', tool: 'tasks.create', status: 'pending', needsApproval: true },
    ],
  }),
  agent('social', 'Social Media Agent', { status: 'waiting' }),
  agent('video', 'Video Agent', { status: 'paused', paused: true, pausedAt: at }),
  agent('code', 'Code Agent', { status: 'error', lastError: { jobId: 'j9', title: 'PR', error: 'GitHub is niet verbonden.', at } }),
];

const orchestration: Orchestration = {
  jobId: 'p1',
  title: 'Weekplanning en ideeën',
  text: 'Maak mijn weekplanning en zoek ideeën',
  status: 'running',
  progress: 50,
  approvalsWaiting: 1,
  createdAt: at,
  updatedAt: at,
  phases: [
    { id: 'understand', label: 'Begrijpen', state: 'done', detail: 'Begrepen als: Planning' },
    { id: 'split', label: 'Opsplitsen', state: 'done', detail: 'In 2 deeltaken' },
    { id: 'assign', label: 'Toewijzen', state: 'done', detail: 'Work Agent → Social Media Agent' },
    { id: 'monitor', label: 'Bewaken', state: 'active', detail: '0 van 2 klaar · 50%' },
    { id: 'merge', label: 'Samenvoegen', state: 'pending', detail: 'Na de laatste deeltaak' },
    { id: 'report', label: 'Eindrapport', state: 'pending', detail: 'Volgt als alles klaar is' },
  ],
  parts: [
    { jobId: 'c1', title: '1. Taken', agentId: 'work', status: 'running', progress: 50, plan: [{ label: 'Taken ophalen', tool: 'brain.today', status: 'running', needsApproval: false }] },
    { jobId: 'c2', title: '2. Posts', agentId: 'social', status: 'awaiting_approval', progress: 0, plan: [{ label: 'Post inplannen', tool: 'content.schedule', status: 'awaiting_approval', needsApproval: true }] },
  ],
};

const jobLog: unknown[] = [
  { id: 'j1', title: 'Weekplanning', agentId: 'work', status: 'running', log: [{ at: '2026-12-21T10:05:00Z', by: 'work', text: 'Stap 1 gestart: Taken ophalen' }] },
  { id: 'j2', title: 'Posts', agentId: 'social', status: 'awaiting_approval', log: [{ at: '2026-12-21T10:07:00Z', by: 'social', text: 'Wacht op goedkeuring', level: 'warning' }] },
  { id: 'j3', title: 'Oud', agentId: 'code', status: 'queued', log: [] },
];
const usage = { today: { calls: 3, inputTokens: 0, outputTokens: 0, costUsd: 0.42 }, settings: { paused: false } };

function setup(orch: Orchestration[] = [orchestration], jobs: unknown[] = jobLog) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? 'GET'} ${url}`);
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/agents') return json(agents);
      if (url === '/api/orchestrator') return json(orch);
      if (url.startsWith('/api/jobs')) return json(jobs);
      if (url === '/api/usage') return json(usage);
      if (url === '/api/costs/pause') return json({ paused: true });
      if (url.endsWith('/pause')) return json({ paused: 1 });
      return json({});
    }),
  );
  const navigate = vi.fn();
  render(<AgentsPage mode="live" navigate={navigate} health={undefined} status={undefined as never} />);
  return { navigate, calls };
}

beforeEach(() => {
  localStorage.removeItem('sbos.agents.view');
  window.location.hash = '#/agents';
});
afterEach(() => vi.unstubAllGlobals());

describe('Agents: team overview', () => {
  beforeEach(() => localStorage.setItem('sbos.agents.view', 'team'));
  it('shows per agent: name, role, status, task, progress, tools, sources, result, error, costs, pause and details', async () => {
    setup();
    const card = (await screen.findByRole('heading', { name: 'Work Agent', level: 3 })).closest('article')!;
    const c = within(card);
    expect(c.getByText('Work Agent rol')).toBeInTheDocument();
    expect(c.getByText('Aan het werk')).toBeInTheDocument();
    expect(c.getByText('Taken ophalen')).toBeInTheDocument();
    expect(c.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
    expect(c.getByText(/1 met goedkeuring/)).toBeInTheDocument();
    expect(c.getByText('1 · Je eigen Second Brain')).toBeInTheDocument();
    expect(c.getByText('Drie taken afgerond.')).toBeInTheDocument();
    expect(card).toHaveTextContent('€0,11 vandaag');
    expect(card).toHaveTextContent('€1,40 deze maand');
    expect(c.getByRole('button', { name: 'Pauzeer Work Agent' })).toBeInTheDocument();
    expect(c.getByRole('button', { name: 'Details van Work Agent' })).toBeInTheDocument();

    const code = (await screen.findByRole('heading', { name: 'Code Agent', level: 3 })).closest('article')!;
    expect(within(code).getByText('GitHub is niet verbonden.')).toBeInTheDocument();
    const video = screen.getByRole('heading', { name: 'Video Agent', level: 3 }).closest('article')!;
    expect(within(video).getByRole('button', { name: 'Hervat Video Agent' })).toBeInTheDocument();
    expect(c.getByText(/^Laatste activiteit:/)).toBeInTheDocument();
  });

  it('pauses an agent and resumes a paused one', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Pauzeer Work Agent' }));
    await waitFor(() => expect(calls).toContain('POST /api/agents/work/pause'));
    fireEvent.click(screen.getByRole('button', { name: 'Hervat Video Agent' }));
    await waitFor(() => expect(calls).toContain('POST /api/agents/video/resume'));
  });

  it('opens details with the plan, and the steps that go through the Approval Center', async () => {
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Details van Work Agent' }));
    const dialog = await screen.findByRole('dialog', { name: 'Details van Work Agent' });
    const plan = within(dialog).getByRole('region', { name: 'Plan' });
    expect(within(plan).getByText('Taken ophalen')).toBeInTheDocument();
    expect(within(plan).getByText('via Approval Center')).toBeInTheDocument();
    expect(within(dialog).getByText(/Vandaag: 2 modelaanroepen/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sluiten' })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(window.location.hash).toBe('#/agents'));
  });
});

describe('Orchestrator', () => {
  it('shows the six phases, each agent’s own plan, and sends you to the Approval Center', async () => {
    const { navigate } = setup();
    const panel = await screen.findByRole('region', { name: /Orchestrator/ });
    const phases = within(panel).getByRole('list', { name: 'Fases' });
    expect(within(phases).getAllByRole('listitem').map((li) => li.querySelector('.orch-phase__label')!.firstChild!.textContent)).toEqual(['Begrijpen', 'Opsplitsen', 'Toewijzen', 'Bewaken', 'Samenvoegen', 'Eindrapport']);
    expect(within(phases).getByText('(bezig)')).toBeInTheDocument();
    const parts = within(panel).getByRole('list', { name: 'Deeltaken per agent' });
    expect(within(parts).getByText('Plan van Social Media Agent')).toBeInTheDocument();
    expect(within(parts).getByText('via Approval Center')).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole('button', { name: 'Naar Approval Center (1)' }));
    expect(navigate).toHaveBeenCalledWith('approvals');
  });

  it('says how to start when there is no command yet', async () => {
    setup([]);
    expect(await screen.findByText(/Nog geen opdracht/)).toBeInTheDocument();
  });
});

describe('Werkplaats', () => {
  it('opens on the workshop by default', async () => {
    setup();
    expect(await screen.findByRole('tab', { name: 'Werkplaats' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('region', { name: 'Werkplaats' })).toBeInTheDocument();
  });

  it('shows every agent as a figure whose pose follows its real status, and opens details on click', async () => {
    setup();
    fireEvent.click(await screen.findByRole('tab', { name: 'Team' }));
    fireEvent.click(await screen.findByRole('tab', { name: 'Werkplaats' }));
    expect(localStorage.getItem('sbos.agents.view')).toBe('workshop');
    const floor = await screen.findByRole('region', { name: 'Werkplaats' });
    const desk = (name: RegExp) => within(floor).getByRole('button', { name });
    expect(desk(/^Work Agent: Aan het werk\. Taken ophalen/).querySelector('svg')).toHaveClass('bot--working');
    expect(desk(/^Social Media Agent: Wacht op jou/).querySelector('svg')).toHaveClass('bot--waiting');
    expect(desk(/^Video Agent: Gepauzeerd\. Gepauzeerd door jou/).querySelector('svg')).toHaveClass('bot--paused');
    expect(desk(/^Code Agent: Fout\. GitHub is niet verbonden/).querySelector('svg')).toHaveClass('bot--error');
    // Jarvis hands out the parts of the running command.
    expect(desk(/^Jarvis, Orchestrator/)).toHaveAccessibleName(/Bewaken: 0 van 2 klaar/);
    expect(within(floor).getByText('1 agent is aan het werk.')).toBeInTheDocument();
    act(() => fireEvent.click(desk(/^Work Agent/)));
    await waitFor(() => expect(window.location.hash).toBe('#/agents/work'));
  });
});

describe('Agents: command deck', () => {
  it('shows active, waiting tasks, errors and API cost today, with the three main buttons', async () => {
    const { navigate, calls } = setup();
    const deck = await screen.findByRole('region', { name: 'Overzicht van je team' });
    const stat = (label: string) => within(deck).getByText(label).nextElementSibling?.textContent;
    await waitFor(() => expect(stat('API-kosten vandaag')).toBe('€0,39'));
    expect(stat('Actief')).toBe('1');
    expect(stat('Wachtende taken')).toBe('2');
    expect(stat('Fouten')).toBe('1');
    expect(within(deck).getByRole('link', { name: '☾ Night Shift' })).toHaveAttribute('href', '#/nightshift');
    fireEvent.click(within(deck).getByRole('button', { name: '+ Nieuwe opdracht' }));
    expect(navigate).toHaveBeenCalledWith('command');
    fireEvent.click(within(deck).getByRole('button', { name: '❚❚ Alles pauzeren' }));
    await waitFor(() => expect(calls).toContain('POST /api/costs/pause'));
  });

  it('lists real events newest first, and says when everyone rests', async () => {
    setup();
    const feed = await screen.findByRole('region', { name: 'Live activiteit' });
    await waitFor(() => expect(within(feed).getAllByRole('listitem')).toHaveLength(2));
    const rows = within(feed).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Wacht op goedkeuring');
    expect(rows[0]).toHaveAttribute('data-agent', 'social');
    expect(rows[1]).toHaveTextContent('Stap 1 gestart');
  });

  it('shows the resting message when nothing happened', async () => {
    setup([], []);
    expect(await screen.findByText('Alle agents zijn in rust. Geef Jarvis een opdracht.')).toBeInTheDocument();
  });

  it('marks waiting with a clock and errors in the workshop; every desk has its identity colour', async () => {
    setup();
    const floor = await screen.findByRole('region', { name: 'Werkplaats' });
    const desk = (name: RegExp) => within(floor).getByRole('button', { name });
    expect(desk(/^Social Media Agent/)).toHaveClass('desk--wait');
    expect(desk(/^Social Media Agent/).querySelector('.desk__mark')).toHaveTextContent('⏱');
    expect(desk(/^Code Agent/)).toHaveClass('desk--error');
    expect(desk(/^Work Agent/)).toHaveClass('desk--flow');
    expect(desk(/^Work Agent/)).toHaveAttribute('data-agent', 'work');
  });
});
