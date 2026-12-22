import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ContentStudio } from '../src/sections/ContentStudio';

const at = '2026-12-17T09:00:00Z';
const version = (id: string, text: string, extra: object = {}) => ({ id, text, rationale: 'Omdat.', source: { origin: 'model', detail: 'claude-opus-5-5', capturedAt: at }, createdAt: at, ...extra });
const calendar = {
  id: 'cnt_cal',
  brief: { idea: 'Lancering', goal: 'Bekendheid', audience: 'Makers', style: 'Direct', format: 'content_calendar' },
  status: 'awaiting_approval',
  approvalId: 'apr_1',
  sources: [{ id: 'p1', kind: 'project', title: 'Second Brain OS' }],
  versions: [
    version('v1', 'oud'),
    version('v2', '| Datum | Kanaal | Onderwerp | Format |\n|---|---|---|---|\n| Ma | LinkedIn | Waarom | LinkedIn-post |', {
      kind: 'brief_change',
      brief: { idea: 'Lancering', goal: 'Bekendheid', audience: 'Studenten', style: 'Direct', format: 'content_calendar' },
      structure: { type: 'calendar', items: [{ date: 'Ma', channel: 'LinkedIn', topic: 'Waarom', format: 'linkedin_post' }] },
    }),
  ],
  createdAt: at,
  updatedAt: at,
};

function setup() {
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/content/drafts') return json([calendar]);
      if (url === '/api/tools/content.draft') return json({ status: 'ok', data: { ...calendar, id: 'cnt_new', derivedFrom: 'cnt_cal', status: 'draft' }, origin: 'model', logId: 'l' });
      return json([]);
    }),
  );
  const navigate = vi.fn();
  render(<ContentStudio health={undefined} mode="live" status={{} as never} navigate={navigate} />);
  return { calls, navigate };
}

afterEach(() => vi.unstubAllGlobals());

describe('Content Studio', () => {
  it('shows channel, audience, goal, tone, sources and the approval state of the version', async () => {
    const { navigate } = setup();
    const detail = await screen.findByRole('tabpanel', { name: 'Versie 2' });
    const meta = detail.closest('.ui-panel') as HTMLElement;
    expect(within(meta).getByText('wacht op goedkeuring', { selector: '.ui-chip' })).toBeTruthy();
    expect(within(meta).getByText('Studenten')).toBeTruthy();
    expect(within(meta).getByText('Meerdere kanalen')).toBeTruthy();
    expect(within(meta).getByText('nieuwe brief')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nieuwe versie' })).toHaveProperty('disabled', true);
    expect(screen.queryByRole('button', { name: /ter goedkeuring aanbieden/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Project: Second Brain OS' }));
    expect(navigate).toHaveBeenCalledWith('brain', 'p1');
  });

  it('turns a calendar row into its own draft, linked to the calendar', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Maak een concept voor "Waarom"' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/tools/content.draft')).toBe(true));
    const sent = calls.find((c) => c.url === '/api/tools/content.draft')!.body!;
    expect(sent.input).toMatchObject({ idea: 'Waarom', format: 'linkedin_post', audience: 'Makers', derivedFrom: 'cnt_cal', sourceIds: ['p1'] });
  });

  it('makes a calendar row only once: the button stays off after the concept exists', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Maak een concept voor "Waarom"' }));
    const done = await screen.findByRole('button', { name: 'Concept voor "Waarom" is gemaakt' });
    expect(done).toBeDisabled();
    fireEvent.click(done);
    expect(calls.filter((c) => c.url === '/api/tools/content.draft')).toHaveLength(1);
  });

  it('compares two versions line by line', async () => {
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Vergelijk met v1' }));
    const diff = screen.getByLabelText('Diff');
    expect(diff.textContent).toMatch(/^- oud\n\+ \| Datum/);
  });
});
