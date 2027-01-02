import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Skills } from '../src/sections/Skills';

const file = (version: string, changelog: string) => ({
  name: 'content-writer',
  version,
  description: 'Schrijft conceptcontent.',
  instructions: '## Doel\nConcepten.',
  allowedTools: ['content.draft'],
  risk: 'low',
  approval: { requireApprovalFor: [], notes: ['Alleen concepten.'] },
  inputSchema: { type: 'object' },
  outputSchema: { type: 'object' },
  tests: [{ name: 't', input: {}, expectOutputKeys: [] }],
  changelog,
});
const summary = {
  ...file('1.0.0', 'eerste'),
  status: 'active',
  activeVersion: '1.0.0',
  source: 'repo',
  versions: [
    { version: '1.1.0', source: 'local', changelog: 'scherper' },
    { version: '1.0.0', source: 'repo', changelog: 'eerste' },
  ],
};

function setup(problems: unknown[] = []) {
  const calls: { method: string; url: string; body?: { text?: string; version?: string } }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ method, url, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/skills') return json({ skills: [summary], problems });
      const v = url.match(/versions\/([\d.]+)$/)?.[1];
      if (v) {
        const f = file(v, v === '1.1.0' ? 'scherper' : 'eerste');
        return json({ file: f, source: v === '1.0.0' ? 'repo' : 'local', text: JSON.stringify(f, null, 2) });
      }
      if (url.includes('next-version')) return json({ version: '1.1.1' });
      if (url.endsWith('/activate')) return json({ ...summary, activeVersion: body.version });
      if (url.endsWith('/versions') && method === 'POST') return json({ ...summary, versions: [{ version: '1.1.1', source: 'local', changelog: '' }, ...summary.versions] });
      return json({});
    }),
  );
  window.location.hash = '#/skills/content-writer';
  render(<Skills health={undefined} mode="live" status={{} as never} navigate={vi.fn()} />);
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('Skills', () => {
  it('lists versions, shows that a newer one is not active, and activates on request', async () => {
    const calls = setup();
    expect(await screen.findByText('nieuwere versie')).toBeTruthy();
    expect(screen.getByText('scherper')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Activeren' }));
    await waitFor(() => expect(calls.find((c) => c.url.endsWith('/activate'))?.body).toEqual({ version: '1.1.0' }));
  });

  it('compares two versions as a diff', async () => {
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Vergelijk' }));
    expect(await screen.findByText('Verschil v1.1.0 → v1.0.0')).toBeTruthy();
    expect(screen.getByLabelText('Diff').textContent).toContain('"changelog": "scherper"');
  });

  it('a new version starts from the current file with the next version number', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Nieuwe versie maken' }));
    const box = (await screen.findByLabelText('Skillbestand (JSON)')) as HTMLTextAreaElement;
    expect(JSON.parse(box.value)).toMatchObject({ version: '1.1.1', changelog: '' });
    fireEvent.click(screen.getByRole('button', { name: 'Versie opslaan (staat uit)' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/skills/content-writer/versions')).toBe(true));
  });

  it('shows skill files that could not be loaded', async () => {
    setup([{ path: 'skills/kapot/1.0.0.skill.json', problems: ['minstens één testgeval'] }]);
    expect(await screen.findByText('Deze skillbestanden zijn niet geladen:')).toBeTruthy();
    expect(screen.getByText('skills/kapot/1.0.0.skill.json')).toBeTruthy();
  });
});
