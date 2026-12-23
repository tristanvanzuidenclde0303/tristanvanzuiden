import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { App } from '../src/App';
import { PushToTalk } from '../src/voice/PushToTalk';
import { MockVoiceProvider, setMicOpen, useMicOpen } from '../src/voice';
import type { VoiceProvider } from '../src/voice';

type Handler = (url: string, init?: RequestInit) => unknown;

function mockFetch(handler: Handler) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const body = handler(url, init);
    return new Response(body === undefined ? null : JSON.stringify(body), { status: body === undefined ? 204 : 200 });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

const health = { ok: true, mode: 'demo', demoMode: true, time: '2026-12-17T09:00:00Z' };
const liveHealth = { ...health, mode: 'live', demoMode: false };
const providerStatus = (state: string, extra: Record<string, unknown> = {}) =>
  ['model', 'graphify', 'github', 'video'].map((provider) => ({ provider, state, id: 'x', detail: `${provider} detail`, checkedAt: '2026-12-17T09:00:00Z', ...extra }));

function defaultHandler(url: string): unknown {
  if (url.startsWith('/api/health')) return health;
  if (url.startsWith('/api/status')) return { mode: 'demo', providers: providerStatus('demo') };
  if (url.startsWith('/api/approvals')) return [];
  if (url.startsWith('/api/brain/graph')) return { nodes: [], edges: [] };
  if (url.startsWith('/api/brain/briefing')) return { date: '2026-12-17', focus: [], dueSoon: [], inboxCount: 0, stale: [], pendingApprovals: 0, summary: '' };
  if (url.startsWith('/api/brain/next-action')) return { entity: null, reason: 'Geen open taken of inbox-items.' };
  if (url.startsWith('/api/voice/turns')) return [];
  return [];
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('App shell', () => {
  it('shows all sections in the navigation, grouped', async () => {
    mockFetch(defaultHandler);
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Hoofdnavigatie' });
    const links = nav.querySelectorAll('a');
    expect([...links].map((a) => a.textContent?.replace(/\d+$/, '').trim())).toEqual([
      'Brain View',
      'Overview',
      'Weekplanning',
      'Agents',
      'Task Queue',
      'Marketing',
      'Content',
      'Video',
      'YouTube',
      'Faceless Studio',
      'Short Factory',
      'Social Media',
      'Trading', 'Screen Copilot',
      'Code',
      'Research',
      'Memory',
      'Files',
      'Asset Library',
      'Skills',
      'Tools',
      'Second Brain',
      'Projects',
      'Automations',
      'Night Shift',
      'Approvals',
      'Kosten',
      'Settings',
    ]);
    expect([...nav.querySelectorAll('ul.rail__group')].map((g) => g.getAttribute('aria-label'))).toEqual(['Company', 'Studios', 'Labs', 'Knowledge', 'System']);
    // Memory and Files open their own tab of the same page
    expect(screen.getByRole('link', { name: 'Memory' })).toHaveAttribute('href', '#/memory/memories');
    expect(screen.getByRole('link', { name: 'Files' })).toHaveAttribute('href', '#/memory/files');
    await waitFor(() => expect(screen.getByRole('note')).toHaveTextContent('DEMO DATA'));
    expect(await screen.findByRole('heading', { name: 'Klaar', level: 2 })).toBeInTheDocument();
    // the areas live on the brain itself
    expect(screen.getByRole('list', { name: 'Hersengebieden' })).toHaveTextContent('Trading');
  });

  it('the sidebar is slim by default, opens on click and closes again; on a phone it is a slide-out menu', async () => {
    mockFetch(defaultHandler);
    render(<App />);
    const nav = screen.getByRole('navigation', { name: 'Hoofdnavigatie' });
    expect(nav).not.toHaveClass('is-expanded');
    // slim: every link still has its name (for screen readers) and a tooltip
    expect(screen.getByRole('link', { name: 'Trading' })).toHaveAttribute('title', 'Trading');
    fireEvent.click(screen.getByRole('button', { name: 'Menu uitklappen' }));
    expect(nav).toHaveClass('is-expanded');
    fireEvent.click(screen.getByRole('button', { name: 'Menu inklappen' }));
    expect(nav).not.toHaveClass('is-expanded');
    // it floats over the page, so it closes with Escape
    fireEvent.click(screen.getByRole('button', { name: 'Menu uitklappen' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(nav).not.toHaveClass('is-expanded');
    // phone menu: opens, closes with Escape and gives focus back to the menu button
    const menu = screen.getByRole('button', { name: 'Menu openen' });
    fireEvent.click(menu);
    expect(nav).toHaveClass('is-open');
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(nav).not.toHaveClass('is-open');
    expect(menu).toHaveFocus();
    // choosing a section closes it
    fireEvent.click(menu);
    act(() => {
      window.location.hash = '#/trading';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(nav).not.toHaveClass('is-open');
  });

  it('says the API is still starting when it cannot be reached, and that it retries by itself', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fail'))));
    render(<App />);
    expect(await screen.findByText('API start op…')).toBeInTheDocument();
    expect(screen.getByText(/De API start nog op/)).toBeInTheDocument();
  });
});

describe('Live Mode', () => {
  it('shows LIVE, real connection states and no demo banner', async () => {
    mockFetch((url) => {
      if (url.startsWith('/api/health')) return liveHealth;
      if (url.startsWith('/api/status')) return { mode: 'live', providers: providerStatus('not_configured') };
      return defaultHandler(url);
    });
    render(<App />);
    expect(await screen.findByRole('button', { name: /Modus: Live/ })).toHaveTextContent('LIVE');
    // the connections sit behind the system status button
    fireEvent.click(screen.getByRole('button', { name: /^Systeemstatus/ }));
    expect(await screen.findByText('Anthropic: niet geconfigureerd')).toBeInTheDocument();
    expect(screen.getByText('Graphify: niet geconfigureerd')).toBeInTheDocument();
    expect(screen.queryByText(/mock/)).not.toBeInTheDocument();
    expect(screen.queryByText('DEMO DATA')).not.toBeInTheDocument();
  });

  it('does not offer the demo voice in Live Mode', async () => {
    mockFetch(() => []);
    render(<PushToTalk mode="live" />);
    expect(screen.getByRole('note')).toHaveTextContent('Spraak staat uit');
    expect(screen.queryByRole('button', { name: /Ingedrukt houden/ })).not.toBeInTheDocument();
  });

  it('marks Graphify stale in system status, and flags the button', async () => {
    mockFetch((url) => {
      if (url.startsWith('/api/health')) return liveHealth;
      if (url.startsWith('/api/status')) return { mode: 'live', providers: providerStatus('connected').map((p) => (p.provider === 'graphify' ? { ...p, stale: true } : p)) };
      return defaultHandler(url);
    });
    render(<App />);
    expect(await screen.findByRole('button', { name: 'Systeemstatus (let op)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Systeemstatus/ }));
    expect(await screen.findByText('Graphify: verouderd')).toBeInTheDocument();
    expect(screen.getByText('Anthropic: verbonden')).toBeInTheDocument();
  });
});

describe('keyboard shortcuts', () => {
  it('? opens the overview; Esc closes it and gives focus back', async () => {
    mockFetch(defaultHandler);
    render(<App />);
    const opener = screen.getByRole('link', { name: 'Second Brain' });
    opener.focus();
    fireEvent.keyDown(window, { key: '?' });
    const dialog = await screen.findByRole('dialog', { name: 'Sneltoetsen' });
    expect(dialog).toHaveTextContent('Code Lab');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Sluiten' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('g then a letter goes to a section, but not while typing', async () => {
    mockFetch(defaultHandler);
    render(<App />);
    fireEvent.keyDown(window, { key: 'g' });
    fireEvent.keyDown(window, { key: 'g' });
    await waitFor(() => expect(window.location.hash).toBe('#/approvals'));
    expect(await screen.findByRole('heading', { name: 'Approval Center', level: 1 })).toBeInTheDocument();

    act(() => {
      window.location.hash = '#/command';
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    const input = await screen.findByLabelText('Opdracht voor je digitale team');
    fireEvent.keyDown(input, { key: 'g' });
    fireEvent.keyDown(input, { key: 'b' });
    expect(window.location.hash).toBe('#/command');
  });

  it('Ctrl+K jumps to the command bar from anywhere', async () => {
    mockFetch(defaultHandler);
    window.location.hash = '#/memory';
    render(<App />);
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    await waitFor(() => expect(document.activeElement?.id).toBe('cmd'));
    expect(window.location.hash).toBe('#/command');
    // text already there is selected, so typing replaces it
    const field = document.getElementById('cmd') as HTMLInputElement;
    fireEvent.change(field, { target: { value: 'oude opdracht' } });
    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect([field.selectionStart, field.selectionEnd]).toEqual([0, 'oude opdracht'.length]);
  });
});

describe('PushToTalk', () => {
  it('records on press, transcribes on release, shows the answer with its origin and marks demo input', async () => {
    const calls: { url: string; body?: unknown }[] = [];
    mockFetch((url, init) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      if (url === '/api/command') return { run: { id: 'r1', result: { origin: 'memory' } }, reply: 'Idee opgeslagen.', needsConfirmation: false };
      if (url === '/api/voice/turns' && init?.method === 'POST') return { id: 'v', at: '', transcript: '', response: '', responseOrigin: 'demo' };
      return [];
    });
    render(<PushToTalk provider={new MockVoiceProvider('idee testje')} />);
    const mic = screen.getByRole('button', { name: /Ingedrukt houden/ });
    fireEvent.pointerDown(mic, { pointerId: 1 });
    expect(screen.getByText('Opname loopt')).toBeInTheDocument();
    await act(async () => {
      fireEvent.pointerUp(mic, { pointerId: 1 });
    });
    // The transcript is shown first; nothing is sent before Bevestigen.
    expect(screen.getByRole('textbox')).toHaveValue('idee testje');
    expect(calls.some((c) => c.url === '/api/command')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    expect(await screen.findByText('Idee opgeslagen.')).toBeInTheDocument();
    expect(screen.getByText('idee testje')).toBeInTheDocument();
    expect(calls.find((c) => c.url === '/api/command')?.body).toEqual({ text: 'idee testje', demo: true, speech: { confidence: 0.92, edited: false, checked: false } });
  });

  it('stop button and Escape return to idle', async () => {
    mockFetch(() => []);
    render(<PushToTalk provider={new MockVoiceProvider()} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: /Ingedrukt houden/ }), { pointerId: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    await waitFor(() => expect(screen.getByText('Klaar')).toBeInTheDocument());
  });

  it('a command that writes shows the plan and only runs after Uitvoeren', async () => {
    const calls: { url: string; method?: string }[] = [];
    const run = {
      id: 'r2',
      status: 'planned',
      intent: { key: 'capture_idea', label: 'Idee vastleggen', explanation: '' },
      skill: { name: 'idea-organizer', version: '1.1.0', description: '' },
      approval: { required: false, reason: '' },
      steps: [{ tool: 'memory.save', label: 'Idee opslaan', risk: 'low' }],
    };
    mockFetch((url, init) => {
      calls.push({ url, method: init?.method });
      if (url === '/api/command') return { run, reply: 'Idee vastleggen. Controleer het plan en kies Uitvoeren.', needsConfirmation: true };
      if (url === '/api/command/runs/r2/execute') return { run: { ...run, status: 'completed', result: { origin: 'memory' } }, reply: 'Idee opgeslagen.', needsConfirmation: false };
      if (url === '/api/voice/turns' && init?.method === 'POST') return { id: 'v' };
      return [];
    });
    render(<PushToTalk provider={new MockVoiceProvider('idee: iets')} />);
    const mic = screen.getByRole('button', { name: /Ingedrukt houden/ });
    fireEvent.pointerDown(mic, { pointerId: 1 });
    await act(async () => {
      fireEvent.pointerUp(mic, { pointerId: 1 });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    const plan = await screen.findByRole('region', { name: 'Plan bevestigen' });
    expect(plan).toHaveTextContent('Idee opslaan');
    expect(plan).toHaveTextContent('idee: iets');
    expect(calls.some((c) => c.url.endsWith('/execute'))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Uitvoeren' }));
    expect(await screen.findByText('Idee opgeslagen.')).toBeInTheDocument();
    expect(calls.filter((c) => c.url.endsWith('/execute'))).toHaveLength(1);
  });

  it('a real microphone shows "Microfoon aan" only while recording, and stops when the window loses focus', async () => {
    mockFetch(() => []);
    let stopped = 0;
    const real: VoiceProvider = {
      id: 'browser',
      label: 'test',
      privacyNote: '',
      demo: false,
      isSupported: () => true,
      startListening: () => undefined,
      stopListening: () => void stopped++,
      speak: (_t, end) => end(),
      stopSpeaking: () => undefined,
    };
    render(
      <>
        <MicIndicator />
        <PushToTalk provider={real} />
      </>,
    );
    expect(screen.queryByText('Microfoon aan')).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Ingedrukt houden/ }), { pointerId: 1 });
    expect(screen.getByText('Microfoon aan')).toBeInTheDocument();
    expect(document.title).toMatch(/^● Microfoon aan/);
    act(() => void window.dispatchEvent(new Event('blur')));
    expect(stopped).toBe(1);
    expect(screen.getByText('Transcriberen')).toBeInTheDocument();
    act(() => setMicOpen(false));
    expect(screen.queryByText('Microfoon aan')).toBeNull();
  });

  it('the demo voice never shows the microphone as on', () => {
    mockFetch(() => []);
    render(
      <>
        <MicIndicator />
        <PushToTalk provider={new MockVoiceProvider()} />
      </>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: /Ingedrukt houden/ }), { pointerId: 1 });
    expect(screen.getByText('Opname loopt')).toBeInTheDocument();
    expect(screen.queryByText('Microfoon aan')).toBeNull();
  });

  it('shows an error when speech is not supported', () => {
    mockFetch(() => []);
    const provider = new MockVoiceProvider();
    provider.isSupported = () => false;
    render(<PushToTalk provider={provider} />);
    fireEvent.pointerDown(screen.getByRole('button', { name: /Ingedrukt houden/ }), { pointerId: 1 });
    expect(screen.getByRole('alert')).toHaveTextContent('werkt niet in deze browser');
  });
});

function MicIndicator() {
  return useMicOpen() ? <span>Microfoon aan</span> : null;
}
