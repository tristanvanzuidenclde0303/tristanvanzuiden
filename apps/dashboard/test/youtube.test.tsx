import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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

function setup(stats: unknown, drafts: unknown[] = []) {
  const calls: { url: string; method: string; body?: unknown }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ url, method, body });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/marketing/brand') return json({ sources: [], chars: 0, sends: '' });
      if (url === '/api/content/drafts') return json(drafts);
      if (url === '/api/youtube/stats') return json(stats);
      if (url === '/api/youtube/shorts') return json({ drafts: [draft('s1', 'short_script'), draft('s2', 'short_script')], dropped: 0, fixedTimes: 1, timestamps: true, source: 'Sparen' });
      if (url === '/api/youtube/subtitles') return json({ draft: draft('sub', 'subtitles'), cues: 12, estimated: true, how: 'script' });
      if (url === '/api/marketing/generate') return json([draft('new', body.format)]);
      return json([]);
    }),
  );
  return calls;
}

const props = { navigate: vi.fn(), health: undefined, mode: 'live' as const, status: {} as never };

describe('YouTube Studio', () => {
  it('writes YouTube titles without a platform picker', async () => {
    const calls = setup({ connected: false, detail: 'x' }, [draft('t1', 'yt_titles')]);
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
    const calls = setup({ connected: false, detail: 'x' });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Shorts uit lange video' }));
    const button = screen.getByRole('button', { name: 'Maak 4 Shorts-concepten' });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Transcript of script'), { target: { value: '[00:00] Welkom bij deze video over sparen en beleggen voor beginners.' } });
    fireEvent.click(button);
    await waitFor(() => expect(calls.find((c) => c.url === '/api/youtube/shorts')).toMatchObject({ body: { count: 4, text: expect.stringContaining('Welkom') } }));
    const note = await screen.findByText(/2 Shorts-concepten uit "Sparen"/);
    expect(note).toHaveTextContent('1× gaf het model een tijdcode');
  });

  it('makes subtitles locally and warns when the timing is estimated', async () => {
    setup({ connected: false, detail: 'x' });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ondertitels' }));
    fireEvent.change(screen.getByLabelText('Transcript of script'), { target: { value: 'Hallo allemaal, vandaag gaat het over sparen voor je eerste huis.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Maak ondertitels' }));
    expect(await screen.findByText(/12 ondertitelregels gemaakt op deze computer/)).toHaveTextContent('de tijden zijn geschat');
  });

  it('shows no numbers without an official connection', async () => {
    setup({ connected: false, detail: 'Geen officiële YouTube-koppeling ingesteld (YOUTUBE_API_KEY en YOUTUBE_CHANNEL_ID).' });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Statistieken' }));
    expect(await screen.findByText('Geen officiële YouTube-koppeling')).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows connected numbers with their origin', async () => {
    setup({
      connected: true,
      stats: { channelId: 'UC1', title: 'Mijn kanaal', subscribers: 50, views: 900, videoCount: 2, origin: 'external', fetchedAt: at, videos: [{ id: 'v1', title: 'Kort', publishedAt: at, views: 200, isShort: true }] },
    });
    render(<YouTubeStudio {...props} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Statistieken' }));
    expect(await screen.findByRole('table')).toHaveTextContent('Kort');
    expect(screen.getByText('Abonnees').nextElementSibling).toHaveTextContent('50');
  });
});
