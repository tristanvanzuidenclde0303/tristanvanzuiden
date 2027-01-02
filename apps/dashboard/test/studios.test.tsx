import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MarketingStudio } from '../src/sections/MarketingStudio';
import { SocialStudio } from '../src/sections/SocialStudio';

const at = '2026-12-18T09:00:00Z';
const version = (id: string, text: string) => ({ id, text, rationale: '', source: { origin: 'model', detail: 'claude', capturedAt: at }, createdAt: at });
const draft = (id: string, format: string, platform: string | undefined, status: string, extra: Record<string, unknown> = {}) => ({
  id,
  brief: { idea: `Idee ${id}`, goal: 'Bereik', audience: 'Starters', style: 'Nuchter', format, platform },
  status,
  versions: [version(`${id}-v1`, `Tekst van ${id}`)],
  brand: [{ id: 'b1', kind: 'source', title: 'tone-of-voice.md' }],
  createdAt: at,
  updatedAt: at,
  ...extra,
});

function setup(drafts: unknown[], brand = [{ id: 'b1', kind: 'source', title: 'tone-of-voice.md' }], failed: { platform: string; error: string }[] = []) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/marketing/brand') return json({ sources: brand, chars: 120, sends: 'Een stuk van je Brand-bestanden gaat mee.' });
      if (url === '/api/content/drafts') return json(drafts);
      if (url === '/api/marketing/generate') return json({ drafts: [draft('new', body.format, body.platforms[0], 'draft')], failed: failed.filter((f) => body.platforms.includes(f.platform)) });
      if (url.endsWith('/submit')) return json({});
      if (url.endsWith('/schedule')) return json({});
      if (url.endsWith('/export')) return new Response('# export', { status: 200, headers: { 'content-disposition': 'attachment; filename="post-x.md"' } });
      if (url.startsWith('/api/library')) return json([]);
      return json([]);
    }),
  );
  return calls;
}

describe('Marketing Studio', () => {
  it('shows the Brand files used, and writes one concept per platform', async () => {
    const calls = setup([]);
    render(<MarketingStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    expect(await screen.findByRole('note')).toHaveTextContent('tone-of-voice.md');
    fireEvent.click(screen.getByRole('tab', { name: 'Advertenties' }));
    fireEvent.change(screen.getByLabelText('Wat bied je aan, en aan wie?'), { target: { value: 'Gratis proefles' } });
    fireEvent.click(screen.getByLabelText('Facebook'));
    fireEvent.click(screen.getByRole('button', { name: 'Maak 2 concepten' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/marketing/generate')).toMatchObject({ body: { format: 'ad', platforms: ['instagram', 'facebook'], idea: 'Gratis proefles' } }));
  });

  it('names the platform that failed and leaves only that one ticked', async () => {
    const calls = setup([], undefined, [{ platform: 'facebook', error: 'Te druk' }]);
    render(<MarketingStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Advertenties' }));
    fireEvent.change(screen.getByLabelText('Wat bied je aan, en aan wie?'), { target: { value: 'Gratis proefles' } });
    fireEvent.click(screen.getByLabelText('Facebook'));
    fireEvent.click(screen.getByRole('button', { name: 'Maak 2 concepten' }));
    expect(await screen.findByText(/Niet gelukt: Facebook \(Te druk\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Maak concept' }));
    await waitFor(() => expect(calls.filter((c) => c.url === '/api/marketing/generate').at(-1)).toMatchObject({ body: { platforms: ['facebook'], idea: 'Gratis proefles' } }));
  });

  it('says so when there are no Brand files yet', async () => {
    setup([], []);
    render(<MarketingStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    expect(await screen.findByRole('note')).toHaveTextContent('Nog geen Brand-bestanden');
  });
});

describe('Social Media Studio', () => {
  it('a concept shows a preview and can only be offered for approval: no export or scheduling yet', async () => {
    const calls = setup([draft('d1', 'social_post', 'tiktok', 'draft')]);
    render(<SocialStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    const card = await screen.findByRole('article', { name: 'Post: Idee d1' });
    expect(within(card).getByText('Tekst van d1')).toBeInTheDocument();
    expect(within(card).getByText(/preview, niet geplaatst/)).toBeInTheDocument();
    expect(within(card).getByText('Merk volgens: tone-of-voice.md.')).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Exporteren/ })).not.toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Inplannen/ })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole('button', { name: 'Ter goedkeuring aanbieden' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/content/drafts/d1/submit')).toMatchObject({ body: { versionId: 'd1-v1' } }));
  });

  it('an approved concept: export and scheduling each ask for confirmation first', async () => {
    const calls = setup([draft('d2', 'caption', 'instagram', 'approved', { approvedVersionId: 'd2-v1' })]);
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    render(<SocialStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    const card = await screen.findByRole('article', { name: 'Caption: Idee d2' });

    fireEvent.click(within(card).getByRole('button', { name: 'Exporteren…' }));
    expect(calls.some((c) => c.url.includes('/export'))).toBe(false);
    expect(within(card).getByRole('group', { name: 'Exporteren bevestigen' })).toHaveTextContent('goedgekeurde versie');
    fireEvent.click(within(card).getByRole('button', { name: 'Exporteer als Markdown' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/content/drafts/d2/export')).toBe(true));

    fireEvent.click(within(card).getByRole('button', { name: 'Inplannen…' }));
    const form = within(card).getByRole('form', { name: 'Inplannen aanvragen' });
    expect(form).toHaveTextContent('Er wordt niets geplaatst');
    fireEvent.change(within(form).getByLabelText('Datum'), { target: { value: '2027-01-05' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Goedkeuring vragen' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/content/drafts/d2/schedule')).toMatchObject({ body: { date: '2027-01-05', platform: 'instagram' } }));
  });

  it('the planning shows your own calendar, with what still waits on approval', async () => {
    setup([
      draft('d3', 'social_post', 'linkedin', 'approved', { schedule: { date: '2026-12-22', platform: 'linkedin', versionId: 'd3-v1', status: 'scheduled' } }),
      draft('d4', 'social_post', 'facebook', 'approved', { schedule: { date: '2026-12-23', platform: 'facebook', versionId: 'd4-v1', status: 'awaiting_approval' } }),
    ]);
    render(<SocialStudio navigate={vi.fn()} health={undefined} mode="live" status={{} as never} />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Planning' }));
    expect(await screen.findByText('zelf publiceren')).toBeInTheDocument();
    expect(screen.getByText('wacht op goedkeuring')).toBeInTheDocument();
  });
});
