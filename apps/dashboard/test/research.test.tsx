import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Research } from '../src/sections/Research';

const report = {
  id: 'res_1',
  question: 'Trends in sparen?',
  purpose: 'general',
  answer: 'Sparen groeit. [1]',
  sources: [{ url: 'https://example.org/a', title: 'Bron A', quote: 'citaat' }],
  assumptions: ['Nederland'],
  uncertainties: ['Cijfers 2025'],
  queries: ['sparen trends'],
  searches: 2,
  model: 'claude-sonnet-5-5',
  origin: 'model',
  createdAt: '2026-12-18T09:00:00Z',
};
const approval = {
  id: 'apr_1',
  toolName: 'web.search',
  summary: 'Op internet zoeken',
  input: { question: 'Nieuwe vraag', maxSearches: 3 },
  details: { action: 'Op internet zoeken', target: 'Zoektool', sends: 'Je zoekvraag gaat naar Anthropic.', files: [] },
  risk: 'medium',
  status: 'pending',
  requestedBy: 'user',
  createdAt: '2026-12-18T09:00:00Z',
};

function setup() {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/research' && method === 'GET') return json([report]);
      if (url === '/api/research' && method === 'POST') return json({ status: 'pending_approval', approvalId: 'apr_2', logId: 'l' });
      if (url.startsWith('/api/approvals?')) return json([approval]);
      if (url === '/api/approvals/apr_1/approve') return json({ status: 'ok', data: report, origin: 'external', logId: 'l' });
      if (url === '/api/usage') return json({ searchesToday: 2, settings: { maxWebSearchesPerDay: 20, maxSearchesPerResearch: 5 } });
      return json([]);
    }),
  );
  return calls;
}

const props = { navigate: vi.fn(), health: undefined, mode: 'live' as const, status: {} as never };

describe('Research', () => {
  it('asks for approval first and shows what will be sent', async () => {
    const calls = setup();
    render(<Research {...props} />);
    expect(await screen.findByText('Je zoekvraag gaat naar Anthropic.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText(/Vandaag 2 van maximaal 20/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Je vraag'), { target: { value: 'Wat speelt er rond sparen?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vraag goedkeuring' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/research' && c.method === 'POST')).toMatchObject({ body: { question: 'Wat speelt er rond sparen?', maxSearches: 3 } }));
    fireEvent.click(screen.getByRole('button', { name: 'Goedkeuren en zoeken' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/approvals/apr_1/approve')).toBe(true));
  });

  it('shows the report with numbered sources, assumptions and uncertainties apart', async () => {
    setup();
    render(<Research {...props} />);
    const panel = (await screen.findByRole('heading', { name: 'Trends in sparen?', level: 2 })).closest('section')!;
    expect(within(panel).getByRole('link', { name: '[1]' })).toHaveAttribute('href', '#rres_1-src-1');
    expect(within(panel).getByRole('link', { name: 'Bron A' })).toHaveAttribute('href', 'https://example.org/a');
    expect(within(panel).getByText('Nederland')).toBeInTheDocument();
    expect(within(panel).getByText('Cijfers 2025')).toBeInTheDocument();
  });
});
