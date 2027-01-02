import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { Memory } from '../src/sections/Memory';

const at = '2026-12-17T09:00:00Z';
const source = (id: string, title: string, category: string, extra: Record<string, unknown> = {}) => ({
  entity: { id, kind: 'source', title, content: '', tags: ['merk'], status: 'active', priority: 'none', relations: [], meta: { category }, source: { origin: 'user' }, createdAt: at, updatedAt: at },
  category,
  file: { id: `f-${id}`, entityId: id, name: title, mime: 'text/markdown', size: 2048, sha256: 'x', createdAt: at },
  text: { readable: true, chars: 40, method: 'text' },
  ...extra,
});
const brand = source('s1', 'huisstijl.md', 'brand');
const strategy = source('s2', 'strategie.txt', 'trading');
const sourceHit = { n: 1, kind: 'file', entityId: 's1', fileId: 'f-s1', fileName: 'huisstijl.md', title: 'huisstijl.md', category: 'brand', excerpt: 'Onze hoofdkleur is groen.' };

function setup({ retrieve = [sourceHit] }: { retrieve?: unknown[] } = {}) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/library/memories') return json([]);
      if (url === '/api/library/retrieve') return json(retrieve);
      if (url === '/api/library/ask') return json({ question: body.question, answer: 'De hoofdkleur is groen [1].', found: true, sources: [sourceHit], sent: [sourceHit], origin: 'model', model: 'claude' });
      if (url === '/api/library/remember') return json({ id: 'm1' });
      if (url === '/api/library/s1/delete') return json({ deleted: true });
      if (url === '/api/library/s1') return json({ ...brand, preview: '# Huisstijl\nOnze hoofdkleur is groen.' });
      if (url.startsWith('/api/library?') && url.includes('category=trading')) return json([strategy]);
      if (url.startsWith('/api/library?') && url.includes('q=')) return json([{ ...brand, snippet: '…hoofdkleur is groen…' }]);
      if (url.startsWith('/api/library')) return json([brand, strategy]);
      return json([]);
    }),
  );
  render(<Memory />);
  return calls;
}

describe('Geheugen & bestanden', () => {
  it('lists files with categories; filtering and searching go to the API', async () => {
    const calls = setup();
    expect(await screen.findByRole('button', { name: 'huisstijl.md' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Brand (1)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Trading (1)' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'huisstijl.md' })).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /^alles/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'hoofdkleur' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoeken' }));
    expect(await screen.findByText('…hoofdkleur is groen…')).toBeInTheDocument();
    expect(calls.some((c) => c.url.includes('/api/library?q=hoofdkleur'))).toBe(true);
  });

  it('opening a file shows its content; deleting asks first and only then calls the API', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'huisstijl.md' }));
    const detail = await screen.findByRole('region', { name: 'Bestand huisstijl.md' });
    expect(within(detail).getByText(/Onze hoofdkleur is groen/)).toBeInTheDocument();
    fireEvent.click(within(detail).getByRole('button', { name: 'Verwijderen' }));
    expect(within(detail).getByRole('alert')).toHaveTextContent('definitief verwijderen');
    expect(calls.some((c) => c.url.endsWith('/delete'))).toBe(false);
    fireEvent.click(within(detail).getByRole('button', { name: 'Ja, definitief verwijderen' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/library/s1/delete')).toMatchObject({ method: 'POST', body: { confirm: true } }));
  });

  it('a question first searches locally and shows what would be sent; the answer lists the files used', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('tab', { name: 'Vragen' }));
    fireEvent.change(screen.getByLabelText('Je vraag'), { target: { value: 'Wat is onze hoofdkleur?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in mijn bestanden' }));
    expect(await screen.findByRole('button', { name: 'Vraag het taalmodel (stuurt 1 stuk)' })).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/library/ask')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: 'Vraag het taalmodel (stuurt 1 stuk)' }));
    expect(await screen.findByText('De hoofdkleur is groen [1].')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Gebruikte bronnen' })).toBeInTheDocument();
    expect(screen.getByText('huisstijl.md')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bewaar antwoord als geheugen' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/library/remember')).toMatchObject({ body: { text: 'De hoofdkleur is groen.', sourceIds: ['s1'] } }));
  });

  it('when nothing matches it says so clearly and sends nothing to the model', async () => {
    const calls = setup({ retrieve: [] });
    fireEvent.click(await screen.findByRole('tab', { name: 'Vragen' }));
    fireEvent.change(screen.getByLabelText('Je vraag'), { target: { value: 'Wat is de btw op fietsen?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in mijn bestanden' }));
    expect(await screen.findByText('Dit staat niet in je bestanden.')).toBeInTheDocument();
    expect(screen.getByText(/Er is niets naar een taalmodel gestuurd/)).toBeInTheDocument();
    expect(calls.some((c) => c.url === '/api/library/ask')).toBe(false);
  });
});
