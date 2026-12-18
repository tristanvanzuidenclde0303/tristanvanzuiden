import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { CodeLab } from '../src/sections/CodeLab';

const at = '2026-12-17T09:00:00Z';
const change = (status: string, extra: object = {}) => ({
  id: 'chg_1',
  title: 'README verduidelijken',
  summary: '',
  status,
  files: [{ path: 'README.md', action: 'modify', reason: 'uitleg', before: 'a\n', after: 'b\n', baseSha: 'abc' }],
  diff: '--- a/README.md\n+++ b/README.md\n-a\n+b',
  impact: { affected: [], tests: [], origin: 'graphify' },
  testsToAdd: [],
  risks: [],
  changelog: '- Changed',
  createdAt: at,
  ...extra,
});

function setup(c: object) {
  const calls: { method: string; url: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/code/changes') return json([c]);
      if (url.endsWith('/request')) return json({ ...c, status: 'awaiting_approval' });
      if (url === '/api/graphify/overview') return json({ configured: false, demo: false, state: 'not_configured', detail: '', stale: false, staleReasons: [] });
      if (url === '/api/code/overview')
        return json({
          repository: 'o/r',
          demo: false,
          github: { state: 'connected', detail: 'Verbonden — o/r', defaultBranch: 'main' },
          branches: [
            { name: 'main', sha: 'a', protected: true, default: true },
            { name: 'feat/bestaat', sha: 'b', protected: false, default: false },
          ],
          commits: [{ sha: 'abcdef1234', message: 'Eerste commit', author: 'Tristan', date: at }],
          graphify: { configured: false, demo: false },
        });
      if (url.endsWith('/checks')) return json({ state: 'not_run', detail: 'Nog niet getest. Code Lab voert zelf geen code uit.', runs: [], demo: false });
      return json({});
    }),
  );
  render(<CodeLab health={undefined} mode="live" status={{} as never} navigate={vi.fn()} />);
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe('Code Lab', () => {
  it('shows the diff and offers a PR for approval, without writing to GitHub', async () => {
    const calls = setup(change('draft'));
    expect(await screen.findByText('+b')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pull request ter goedkeuring aanbieden' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/code/changes/chg_1/request')).toBe(true));
    expect(calls.find((c) => c.url.endsWith('/request'))!.body).toEqual({ branch: 'feat/readme-verduidelijken', base: 'main', confirmRemovals: false });
    expect(calls.some((c) => c.url.includes('github.create_pull_request'))).toBe(false);
  });

  it('while waiting for approval: no second request and no delete', async () => {
    setup(change('awaiting_approval', { branch: 'feat/x', approvalId: 'apr_1' }));
    expect(await screen.findByText(/Wacht op je goedkeuring/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Pull request ter goedkeuring aanbieden' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Wijziging verwijderen' })).toBeNull();
  });

  it('shows the rejection reason and the opened PR', async () => {
    setup(change('rejected', { decisionNote: 'eerst tests' }));
    expect(await screen.findByText('Afgewezen: eerst tests')).toBeTruthy();
  });

  it('shows per change which files change, what, why, risks and the honest test state', async () => {
    setup(change('draft', { files: [{ path: 'README.md', action: 'modify', reason: 'uitleg', before: 'a\n', after: 'b\n', added: 1, removed: 1 }], risks: ['Geen gekoppelde of nieuwe tests gevonden.'] }));
    const table = await screen.findByRole('table');
    expect(table).toHaveTextContent('README.md');
    expect(table).toHaveTextContent('wijzigen');
    expect(table).toHaveTextContent('+1');
    expect(table).toHaveTextContent('uitleg');
    expect(screen.getByText('Geen gekoppelde of nieuwe tests gevonden.')).toBeTruthy();
    expect(await screen.findByText('CI: nog niet getest')).toBeTruthy();
    expect(screen.getByText(/Code Lab voert zelf geen code uit/)).toBeTruthy();
  });

  it('blocks main, production and existing branch names before anything is requested', async () => {
    const calls = setup(change('draft'));
    const input = await screen.findByLabelText('Nieuwe branch');
    const button = screen.getByRole('button', { name: 'Pull request ter goedkeuring aanbieden' });
    for (const name of ['main', 'production', 'release/1.0']) {
      fireEvent.change(input, { target: { value: name } });
      expect(screen.getByText(/schrijft daar nooit naartoe/)).toBeTruthy();
      expect(button).toBeDisabled();
    }
    await screen.findAllByText('feat/bestaat');
    fireEvent.change(input, { target: { value: 'feat/bestaat' } });
    expect(screen.getByText(/bestaat al op GitHub/)).toBeTruthy();
    expect(calls.some((c) => c.url.endsWith('/request'))).toBe(false);
  });

  it('a change that deletes code needs its own tick', async () => {
    const calls = setup(change('draft', { files: [{ path: 'src/old.ts', action: 'delete', reason: 'ongebruikt', before: 'x\n', after: '', added: 0, removed: 1 }] }));
    const button = await screen.findByRole('button', { name: 'Pull request ter goedkeuring aanbieden' });
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /code verwijdert in/ }));
    expect(button).toBeEnabled();
    fireEvent.click(button);
    await waitFor(() => expect(calls.find((c) => c.url.endsWith('/request'))?.body).toMatchObject({ confirmRemovals: true }));
  });

  it('shows the repository overview and the safety rules', async () => {
    setup(change('draft'));
    expect(await screen.findByText('Eerste commit')).toBeTruthy();
    expect(screen.getByText('Wat Code Lab nooit vanzelf doet')).toBeTruthy();
    expect(screen.getByText(/Secrets uitlezen/)).toBeTruthy();
  });
});
