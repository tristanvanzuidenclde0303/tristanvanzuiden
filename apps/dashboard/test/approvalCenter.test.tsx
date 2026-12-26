import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { ApprovalCenter } from '../src/sections/ApprovalCenter';

const base = {
  toolName: 'github.create_pull_request',
  rationale: 'README duidelijker maken',
  risk: 'high',
  requestedBy: 'user',
  createdAt: '2026-12-17T10:00:00.000Z',
  editable: [
    { key: 'branch', label: 'Naam van de nieuwe branch' },
    { key: 'base', label: 'Doelbranch van de pull request' },
  ],
  details: {
    action: 'Nieuwe branch maken en een pull request openen',
    target: 'demo/voorbeeld-repo (DEMO DATA) · docs/readme → main',
    sends: 'De nieuwe inhoud van 1 bestand(en) naar GitHub.',
    files: [{ path: 'README.md', change: 'wijzigen' }],
  },
};
const pending = { ...base, id: 'a1', summary: 'Pull request openen vanaf docs/readme', status: 'pending', input: { changeSetId: 'c1', branch: 'docs/readme', base: 'main' } };
const failed = { ...base, id: 'a2', summary: 'Pull request openen vanaf docs/oud', status: 'failed', error: 'README.md is op GitHub veranderd', input: { changeSetId: 'c2', branch: 'docs/oud', base: 'main' } };

function setup() {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/approvals') return json([pending, failed]);
      return json({ ...pending });
    }),
  );
  render(<ApprovalCenter />);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('Approval Center', () => {
  it('shows action, target, data sent, files, risk and reason', async () => {
    setup();
    const card = await screen.findByRole('article', { name: 'Pull request openen vanaf docs/readme' });
    const facts = within(card);
    expect(facts.getByText('Nieuwe branch maken en een pull request openen')).toBeTruthy();
    expect(facts.getByText('demo/voorbeeld-repo (DEMO DATA) · docs/readme → main')).toBeTruthy();
    expect(facts.getByText('De nieuwe inhoud van 1 bestand(en) naar GitHub.')).toBeTruthy();
    expect(facts.getByText('README.md')).toBeTruthy();
    expect(facts.getByText('README duidelijker maken')).toBeTruthy();
    expect(facts.getByText('jij')).toBeTruthy();
    // The failed one is not in "Wacht op jou".
    expect(screen.queryByText('Pull request openen vanaf docs/oud')).toBeNull();
  });

  it('edits only the editable fields', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Bewerken' }));
    fireEvent.change(screen.getByLabelText('Naam van de nieuwe branch'), { target: { value: 'docs/nieuw' } });
    fireEvent.click(screen.getByRole('button', { name: 'Wijziging opslaan' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/approvals/a1/edit')?.body).toEqual({ changes: { branch: 'docs/nieuw', base: 'main' } }));
  });

  it('retries a failed request from the Mislukt tab', async () => {
    const calls = setup();
    fireEvent.click(await screen.findByRole('tab', { name: /Mislukt/ }));
    expect(screen.getByRole('alert')).toHaveTextContent('README.md is op GitHub veranderd');
    expect(screen.queryByRole('button', { name: 'Goedkeuren en uitvoeren' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.url === '/api/approvals/a2/retry')).toBe(true));
  });
});
