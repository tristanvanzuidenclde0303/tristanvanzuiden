import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { VideoStudio } from '../src/sections/VideoStudio';
import { parseSubtitles, parseTime, formatTime } from '../src/videoTime';

const at = '2026-12-17T09:00:00Z';
const asset = { id: 'vas_1', name: 'talk.mp4', mime: 'video/mp4', size: 2_000_000, sha256: 'a'.repeat(64), role: 'upload', durationSec: 30, origin: 'user', createdAt: at };
const project = { id: 'vpr_1', title: 'Talk', assetId: 'vas_1', edits: { aspect: 'original' }, createdAt: at, updatedAt: at };
const job = { id: 'vjb_1', kind: 'edit', title: 'Render: Talk', projectId: 'vpr_1', inputAssetId: 'vas_1', provider: 'ffmpeg', operations: ['trim', 'vertical'], spec: {}, status: 'draft', progress: 0, external: false, demo: false, outputAssetIds: [], createdAt: at, updatedAt: at };

function setup(providerState: 'connected' | 'not_configured' = 'connected') {
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/video/provider')
        return json(providerState === 'connected' ? { id: 'ffmpeg', demo: false, external: false, supports: ['trim', 'vertical', 'thumbnail', 'subtitles', 'select_clips'], check: { state: 'connected', id: 'ffmpeg', detail: 'FFmpeg 7' } } : { id: 'none', demo: false, external: false, supports: [], check: { state: 'not_configured', id: 'none', detail: 'Er is geen videoprovider geconfigureerd.' } });
      if (url === '/api/video/assets') return json([asset]);
      if (url === '/api/video/projects') return json([project]);
      if (url === '/api/video/jobs' && method === 'GET') return json([job]);
      if (url === '/api/video/projects/vpr_1') return json({ ...project, ...(calls.at(-1)?.body ?? {}) });
      if (url === '/api/video/jobs/vjb_1/request') return json({ ...job, status: 'awaiting_approval', approvalId: 'apr_1' });
      return json([]);
    }),
  );
  window.location.hash = '#/video/vpr_1';
  render(<VideoStudio health={undefined} mode="live" status={{} as never} navigate={vi.fn()} />);
  return { calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  window.location.hash = '';
});

describe('video time helpers', () => {
  it('reads times and subtitles', () => {
    expect(parseTime('1:15.5')).toBe(75.5);
    expect(parseTime('00:01:02,250')).toBe(62.25);
    expect(parseTime('abc')).toBeUndefined();
    expect(formatTime(75.5)).toBe('1:15.5');
    expect(parseSubtitles('1\n00:00:01,000 --> 00:00:02,500\nHallo\nallemaal\n\n0:03 --> 0:04 Doei\n0:05 --> 0:04 fout')).toEqual({
      cues: [
        { start: 1, end: 2.5, text: 'Hallo\nallemaal' },
        { start: 3, end: 4, text: 'Doei' },
      ],
      problems: [7],
    });
  });
});

describe('Video Studio', () => {
  it('saves an edit plan with trim, 9:16 and subtitles', async () => {
    const { calls } = setup();
    await screen.findByLabelText('Video Talk');
    fireEvent.change(screen.getByLabelText('Begin (minuten:seconden)'), { target: { value: '0:02' } });
    fireEvent.blur(screen.getByLabelText('Begin (minuten:seconden)'));
    fireEvent.change(screen.getByLabelText('Einde (minuten:seconden)'), { target: { value: '0:12.5' } });
    fireEvent.blur(screen.getByLabelText('Einde (minuten:seconden)'));
    fireEvent.click(screen.getByLabelText('9:16 verticaal (Reels, Shorts, TikTok)'));
    fireEvent.change(screen.getByLabelText('Regels'), { target: { value: '0:03 --> 0:05 Welkom' } });
    expect(screen.getByText('1 regel gelezen')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Render klaarzetten' })).toHaveProperty('disabled', true);
    fireEvent.click(screen.getByRole('button', { name: 'Bewerkplan opslaan' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH')).toBe(true));
    expect(calls.find((c) => c.method === 'PATCH')!.body).toMatchObject({
      edits: { aspect: '9:16', trim: { start: 2, end: 12.5 }, subtitles: { cues: [{ start: 3, end: 5, text: 'Welkom' }], burnIn: false } },
    });
  });

  it('asks for approval before a render starts', async () => {
    const { calls } = setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Goedkeuring aanvragen' }));
    await waitFor(() => expect(calls.some((c) => c.url === '/api/video/jobs/vjb_1/request')).toBe(true));
    expect(calls.some((c) => c.url.startsWith('/api/tools/video.render'))).toBe(false);
  });

  it('says honestly when no provider is set, and still allows editing', async () => {
    setup('not_configured');
    expect(await screen.findByText(/Renderen kan nog niet\./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Render klaarzetten' })).toHaveProperty('disabled', true);
    expect(screen.getByText('Klaarzetten kan zodra er een videoprovider is ingesteld.')).toBeTruthy();
  });
});
