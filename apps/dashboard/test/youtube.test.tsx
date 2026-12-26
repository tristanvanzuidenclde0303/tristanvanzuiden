import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { YouTubeStudio } from '../src/sections/YouTubeStudio';

const at = '2026-12-18T09:00:00Z';
const draft = (id: string, format: string, status = 'draft') => ({
  id,
  brief: { idea: `Idee ${id}`, goal: 'Bereik', audience: 'Kijkers', style: 'Direct', format, platform: 'youtube' },
  status,
  versions: [{ id: `${id}-v1`, text: `Tekst van ${id}`, rationale: '', source: { origin: 'model', detail: 'claude', capturedAt: at }, createdAt: at }],
  createdAt: at,
  updatedAt: at,
});

type Route = (method: string, body: any) => unknown;
const NOT_CONNECTED = { source: 'none', signedIn: false, oauthConfigured: false, canUpload: false, scopes: [], detail: 'YouTube is niet verbonden. Zet YOUTUBE_OAUTH_CLIENT_ID en YOUTUBE_OAUTH_CLIENT_SECRET in .env en log in met Google.' };

function setup(routes: Record<string, Route | unknown> = {}, drafts: unknown[] = []) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  const base: Record<string, Route | unknown> = {
    '/api/marketing/brand': { sources: [], chars: 0, sends: '' },
    '/api/content/drafts': drafts,
    '/api/youtube/connection': NOT_CONNECTED,
    '/api/youtube/shorts': { drafts: [draft('s1', 'short_script'), draft('s2', 'short_script')], dropped: 0, fixedTimes: 1, timestamps: true, source: 'Sparen' },
    '/api/youtube/subtitles': { draft: draft('sub', 'subtitles'), cues: 12, estimated: true, how: 'script' },
    '/api/marketing/generate': (_m: string, body: { format: string }) => ({ drafts: [draft('new', body.format)], failed: [] }),
    ...routes,
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const key = Object.keys(base).find((k) => k === url) ?? Object.keys(base).find((k) => k.endsWith('*') && url.startsWith(k.slice(0, -1)));
      const hit = key ? base[key] : [];
      const out = typeof hit === 'function' ? (hit as Route)(method, body) : hit;
      if (out instanceof Response) return out;
      return new Response(JSON.stringify(out), { status: 200 });
    }),
  );
  return calls;
}
const fail = (status: number, error: string) => () => new Response(JSON.stringify({ error }), { status });

const metric = (value?: number, previous?: number, missing?: string) => ({ value, previous, missing });
const DASHBOARD = {
  source: 'oauth',
  origin: 'external',
  period: 28,
  startDate: '2026-11-18',
  endDate: '2026-12-15',
  channel: { title: 'Mijn kanaal', subscribers: 2000, views: 90000, videoCount: 4 },
  metrics: {
    views: metric(10000, 8000),
    shortsViews: metric(undefined, undefined, 'YouTube gaf dit niet terug.'),
    watchMinutes: metric(24000, 20000),
    avgViewDuration: metric(95, 100),
    retention: metric(31, 40),
    likes: metric(120, 300),
    comments: metric(10, 30),
    subscribersNet: metric(50, 40),
  },
  daily: [
    { date: '2026-12-14', views: 300 },
    { date: '2026-12-15', views: 500 },
  ],
  topVideos: [{ id: 'b', title: 'Budget-tip', views: 6000, avgViewPercentage: 72, isShort: true }],
  trends: [{ title: 'Weergaven 25% hoger', detail: '10.000 tegen 8.000', basis: 'YouTube Analytics, 28 dagen' }],
  weakPoints: [{ title: 'Kijkers haken vroeg af', detail: 'Gemiddeld 31% bekeken.', basis: 'YouTube Analytics: averageViewPercentage', severity: 'warn' }],
  gaps: ['Shorts-views: niet beschikbaar'],
  fetchedAt: at,
};

const variant = (label: string) => ({
  label,
  addedValue: `Eigen proef: ${label} met echte cijfers`,
  hook: `Hook ${label}`,
  script: `Script ${label}`,
  voiceover: `Voice-over ${label}`,
  shotlist: [{ time: '0-3s', shot: 'Gezicht in beeld' }],
  captions: ['Tekst 1'],
  title: `Titel ${label}`,
  description: `Beschrijving ${label}`,
  hashtags: ['#sparen'],
  thumbnail: { text: 'WAT?', composition: 'Gezicht links', colors: 'geel' },
});
const PACKAGE = { id: 'p1', idea: 'Noodfonds opbouwen', variants: [variant('Zelf getest'), variant('Mijn fout'), variant('Uitgetekend')], dropped: [], sources: [], prompts: [{ purpose: 'Shorts Factory: 3 varianten', system: 'Je bent een Shorts-producent.', prompt: 'Idee: Noodfonds opbouwen', model: 'claude', at }], origin: 'model', model: 'claude', createdAt: at, updatedAt: at };

const part = (status: string) => ({ status });
const RELEASE = {
  id: 'r1',
  title: 'Mijn Short',
  description: 'Over sparen',
  tags: [],
  isShort: true,
  thumbnailConcept: 'Gezicht + WAT?',
  parts: { title: part('draft'), description: part('approved'), thumbnail: part('pending'), video: part('draft') },
  sources: [{ label: 'Shorts-pakket "Noodfonds opbouwen"' }],
  prompts: PACKAGE.prompts,
  createdAt: at,
  updatedAt: at,
};

const props = { navigate: vi.fn(), health: undefined, mode: 'live' as const, status: {} as never };

describe('YouTube Studio', () => {
  it('opens the part a deep link names, such as #/youtube/factory from Faceless Studio', () => {
    setup();
    window.location.hash = '#/youtube/factory';
    render(<YouTubeStudio {...props} />);
    expect(screen.getByRole('tab', { name: 'Shorts Factory' })).toHaveAttribute('aria-selected', 'true');
    window.location.hash = '';
  });

  it('writes YouTube titles without a platform picker', async () => {
    const calls = setup({}, [draft('t1', 'yt_titles')]);
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Video' }));
    expect(screen.queryByRole('group', { name: 'Platforms' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', { name: /Soort/ }), { target: { value: 'yt_titles' } });
    fireEvent.change(screen.getByLabelText(/Waar gaat de video over/), { target: { value: 'Sparen met een klein inkomen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Maak concept' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/marketing/generate')).toMatchObject({ body: { format: 'yt_titles', platforms: ['youtube'] } }));
    expect(await screen.findByRole('article', { name: /Titels: Idee t1/ })).toBeInTheDocument();
  });

  it('turns a long video into Shorts concepts and says what it corrected', async () => {
    const calls = setup();
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Repurposing' }));
    const form = within(screen.getByRole('form', { name: 'Shorts maken uit een lange video' }));
    const button = form.getByRole('button', { name: 'Maak 4 Shorts-concepten' });
    expect(button).toBeDisabled();
    fireEvent.change(form.getByLabelText('Transcript of script'), { target: { value: '[00:00] Welkom bij deze video over sparen en beleggen voor beginners.' } });
    fireEvent.click(button);
    await waitFor(() => expect(calls.find((c) => c.url === '/api/youtube/shorts')).toMatchObject({ body: { count: 4, text: expect.stringContaining('Welkom') } }));
    const note = await screen.findByText(/2 Shorts-concepten uit "Sparen"/);
    expect(note).toHaveTextContent('1× gaf het model een tijdcode');
  });

  it('makes subtitles locally and warns when the timing is estimated', async () => {
    setup();
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Repurposing' }));
    const form = within(screen.getByRole('form', { name: 'Ondertitels maken' }));
    fireEvent.change(form.getByLabelText('Transcript of script'), { target: { value: 'Hallo allemaal, vandaag gaat het over sparen voor je eerste huis.' } });
    fireEvent.click(form.getByRole('button', { name: 'Maak ondertitels' }));
    expect(await screen.findByText(/12 ondertitelregels gemaakt op deze computer/)).toHaveTextContent('de tijden zijn geschat');
  });

  it('says clearly that YouTube is not connected, and shows no numbers', async () => {
    setup({ '/api/youtube/dashboard*': fail(409, 'YouTube is niet verbonden: er worden geen cijfers getoond of verzonnen.') });
    render(<YouTubeStudio {...props} />);
    expect(await screen.findByRole('status', { name: 'YouTube-koppeling' })).toHaveTextContent('YouTube is niet verbonden');
    expect(screen.getByText('Niet geconfigureerd')).toBeInTheDocument();
    expect(await screen.findByText(/geen cijfers getoond of verzonnen/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inloggen met Google' })).toBeDisabled();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows real channel numbers per period, with growth, what is missing, trends and weak points', async () => {
    const calls = setup({ '/api/youtube/connection': { ...NOT_CONNECTED, source: 'oauth', signedIn: true, oauthConfigured: true, detail: 'Aangemeld als Mijn kanaal.' }, '/api/youtube/dashboard*': DASHBOARD });
    render(<YouTubeStudio {...props} />);
    const views = (await screen.findByText('Weergaven', { selector: 'dt' })).closest('.yt-tile') as HTMLElement;
    expect(views).toHaveTextContent('10.000');
    expect(views).toHaveTextContent('+25%');
    expect((screen.getByText('Shorts-weergaven').closest('.yt-tile') as HTMLElement)).toHaveTextContent('niet beschikbaar');
    expect(screen.getByText('Retentie (gem. % bekeken)').closest('.yt-tile')).toHaveTextContent('31%');
    expect(screen.getByRole('region', { name: 'Nieuwe trends op je kanaal' })).toHaveTextContent('Weergaven 25% hoger');
    expect(screen.getByRole('region', { name: 'Waar je kijkers of groei verliest' })).toHaveTextContent('Op basis van: YouTube Analytics: averageViewPercentage');
    expect(screen.getByRole('table')).toHaveTextContent('Budget-tip');
    expect(screen.getByRole('note')).toHaveTextContent('Shorts-views: niet beschikbaar');
    fireEvent.click(screen.getByRole('radio', { name: '7 dagen' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/youtube/dashboard?days=7')).toBe(true));
  });

  it('makes three Shorts variants from one idea, each with its own angle, and can send one to approval', async () => {
    let packages: unknown[] = [];
    const calls = setup({
      '/api/youtube/packages': (method: string) => (method === 'POST' ? ((packages = [PACKAGE]), PACKAGE) : packages),
      '/api/youtube/releases': (method: string) => (method === 'POST' ? RELEASE : [RELEASE]),
      '/api/youtube/topics': [],
      '/api/video/assets': [],
    });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shorts Factory' }));
    const form = within(await screen.findByRole('form', { name: 'Shorts maken van één idee' }));
    fireEvent.change(form.getByLabelText('Idee'), { target: { value: 'Noodfonds opbouwen' } });
    fireEvent.click(form.getByRole('button', { name: 'Maak 3 varianten' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/youtube/packages' && c.method === 'POST')).toMatchObject({ body: { idea: 'Noodfonds opbouwen' } }));
    const cards = await screen.findAllByRole('article', { name: /^Variant \d/ });
    expect(cards).toHaveLength(3);
    expect(cards[1]).toHaveTextContent('Eigen invalshoek');
    expect(cards[1]).toHaveTextContent('Hook Mijn fout');
    expect(screen.queryByRole('button', { name: /tientallen|alles tegelijk/i })).toBeNull();
    fireEvent.click(within(cards[0]).getByRole('button', { name: 'Klaarzetten voor goedkeuring' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/youtube/releases' && c.method === 'POST')).toMatchObject({ body: { packageId: 'p1', variant: 0 } }));
    expect(await screen.findByRole('tab', { name: 'Goedkeuring', selected: true })).toBeInTheDocument();
  });

  it('approves title, description, thumbnail and video separately, and blocks the upload until all four are approved', async () => {
    const calls = setup({
      '/api/youtube/releases': [RELEASE],
      '/api/youtube/releases/r1/request': { ...RELEASE, parts: { ...RELEASE.parts, title: part('pending') } },
      '/api/video/assets': [],
    });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Goedkeuring' }));
    const parts = within(await screen.findByRole('list', { name: 'Onderdelen om goed te keuren' }));
    const items = parts.getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('h4')?.textContent)).toEqual(['Titel', 'Beschrijving', 'Thumbnail', 'Video']);
    expect(items[1]).toHaveTextContent('goedgekeurd');
    expect(items[2]).toHaveTextContent('wacht op jou');
    expect(screen.getByRole('button', { name: 'Vraag goedkeuring voor privé-upload' })).toBeDisabled();
    expect(screen.getByText(/Keur eerst alle vier de onderdelen goed \(titel, thumbnail, video nog niet\)/)).toBeInTheDocument();
    fireEvent.click(within(items[0]).getByRole('button', { name: 'Vraag goedkeuring' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/youtube/releases/r1/request')).toMatchObject({ method: 'POST', body: { parts: ['title'] } }));
    fireEvent.click(screen.getByText('Bronbestanden en gebruikte AI-instructies'));
    expect(screen.getByText('Shorts-pakket "Noodfonds opbouwen"')).toBeInTheDocument();
    expect(screen.getByText('Je bent een Shorts-producent.')).toBeInTheDocument();
  });
});
