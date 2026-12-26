import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { VideoStudio } from '../src/sections/VideoStudio';
import { buildLayers, designWidthFor } from '../src/video/layers';

const at = '2026-12-18T09:00:00Z';
const asset = { id: 'vas_1', name: 'talk.mp4', mime: 'video/mp4', size: 2_000_000, sha256: 'a'.repeat(64), role: 'upload', durationSec: 30, width: 1920, height: 1080, origin: 'user', createdAt: at };
const out = (id: string, name: string, role: string) => ({ ...asset, id, name, role, size: 1_000_000, jobId: 'vjb_done' });
const base = { kind: 'edit', provider: 'ffmpeg', operations: ['vertical'], spec: {}, progress: 0, external: false, demo: false, outputAssetIds: [], createdAt: at, updatedAt: at };
const jobs = [
  { ...base, id: 'vjb_run', title: 'Render: Bezig', status: 'processing', progress: 42, startedAt: at },
  { ...base, id: 'vjb_done', title: 'Render: Klaar', status: 'completed', progress: 100, outputAssetIds: ['o1', 'o2'], finishedAt: at },
  { ...base, id: 'vjb_fail', title: 'Render: Mis', status: 'failed', error: 'FFmpeg stopte met code 1. De schijf is vol. Melding van FFmpeg: No space left on device' },
];

function fakeCanvas() {
  const ctx = { font: '', measureText: (t: string) => ({ width: t.length * 10 }), fillText: vi.fn(), strokeText: vi.fn(), beginPath: vi.fn(), roundRect: vi.fn(), fill: vi.fn() };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb: BlobCallback) {
    cb(new Blob(['png'], { type: 'image/png' }));
  });
}

function setup(project: Record<string, unknown>) {
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  let n = 0;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined });
      const json = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
      if (url === '/api/video/provider') return json({ id: 'ffmpeg', demo: false, external: false, supports: ['trim', 'vertical', 'thumbnail', 'subtitles', 'select_clips', 'separate_clips', 'text_overlay'], check: { state: 'connected', id: 'ffmpeg', detail: 'FFmpeg 9' } });
      if (url === '/api/video/assets') return json([asset, out('o1', 'talk-9x16.mp4', 'render'), out('o2', 'talk.srt', 'subtitles')]);
      if (url === '/api/video/projects') return json([project]);
      if (url === '/api/video/jobs' && method === 'GET') return json(jobs);
      if (url === '/api/video/layers') return json({ sha256: String(++n).repeat(64) });
      if (url === '/api/video/jobs' && method === 'POST') return json({ ...base, id: 'vjb_new', title: 'Render: Talk', status: 'draft' });
      if (url === '/api/video/projects/vpr_1') return json({ ...project, ...(calls.at(-1)?.body ?? {}) });
      return json([]);
    }),
  );
  window.location.hash = '#/video/vpr_1';
  render(<VideoStudio health={undefined} mode="live" status={{} as never} navigate={vi.fn()} />);
  return { calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.location.hash = '';
});

const project = { id: 'vpr_1', title: 'Talk', assetId: 'vas_1', edits: { aspect: 'original' }, createdAt: at, updatedAt: at };

describe('Video Studio: text layers, clips and results', () => {
  it('adds a text layer and separate clips to the edit plan', async () => {
    const { calls } = setup(project);
    await screen.findByLabelText('Video Talk');
    fireEvent.click(screen.getByRole('button', { name: 'Tekstlaag toevoegen' }));
    const layer = screen.getByRole('group', { name: 'Tekstlaag 1' });
    fireEvent.change(within(layer).getByLabelText('Tekst 1'), { target: { value: 'Kijk dit' } });
    fireEvent.click(within(layer).getByLabelText(/ook op de thumbnail/));
    fireEvent.change(screen.getByLabelText('Clip van (minuten:seconden)'), { target: { value: '0:01' } });
    fireEvent.change(screen.getByLabelText('Clip tot (minuten:seconden)'), { target: { value: '0:04' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clip toevoegen' }));
    fireEvent.click(screen.getByLabelText('Elke clip als losse video'));
    fireEvent.change(screen.getByLabelText('Beschrijving'), { target: { value: 'Over sparen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bewerkplan opslaan' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH')).toBeDefined());
    const body = calls.find((c) => c.method === 'PATCH')!.body!;
    expect(body).toMatchObject({ description: 'Over sparen', edits: { clipMode: 'separate', clips: [{ start: 1, end: 4 }], overlays: [{ text: 'Kijk dit', position: 'top', onThumbnail: true }] } });
  });

  it('draws the text layers and burned-in subtitle lines, uploads them, then sets the render ready', async () => {
    fakeCanvas();
    const withLayers = {
      ...project,
      edits: {
        aspect: '9:16',
        subtitles: { cues: [{ start: 1, end: 2, text: 'Hallo' }, { start: 3, end: 4, text: 'Hallo' }, { start: 5, end: 6, text: 'Doei' }], burnIn: true },
        overlays: [{ id: 't1', text: 'Kijk dit', position: 'top', size: 'l', style: 'box', color: 'yellow' }],
      },
    };
    const { calls } = setup(withLayers);
    await screen.findByLabelText('Video Talk');
    fireEvent.click(screen.getByRole('button', { name: 'Render klaarzetten' }));
    await waitFor(() => expect(calls.find((c) => c.url === '/api/video/jobs' && c.method === 'POST')).toBeDefined());
    // 1 text layer + 2 different subtitle texts ("Hallo" twice is drawn once).
    expect(calls.filter((c) => c.url === '/api/video/layers')).toHaveLength(3);
    const job = calls.find((c) => c.url === '/api/video/jobs' && c.method === 'POST')!.body!;
    expect(job).toMatchObject({ kind: 'edit', projectId: 'vpr_1', designWidth: 1080 });
    expect((job.layers as { kind: string; timeBase: string; start?: number }[]).map((l) => [l.kind, l.timeBase, l.start])).toEqual([
      ['text', 'output', undefined],
      ['subtitle', 'source', 1],
      ['subtitle', 'source', 3],
      ['subtitle', 'source', 5],
    ]);
  });

  it('shows progress, a verified result to watch and download, and a clear error', async () => {
    setup(project);
    expect(await screen.findByText(/Renderen… 42%/)).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Voortgang Render: Bezig' })).toHaveAttribute('aria-valuenow', '42');
    expect(screen.getByText(/Voltooid: FFmpeg is zonder fouten gestopt en de 2 bestanden zijn gecontroleerd/)).toHaveTextContent('Er is niets gepubliceerd');
    expect(screen.getByRole('button', { name: /Download video talk-9x16\.mp4/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download ondertitels \(\.srt\) talk\.srt/ })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Render mislukt. FFmpeg stopte met code 1. De schijf is vol.');
    expect(screen.getByRole('button', { name: 'Opnieuw aanvragen' })).toBeInTheDocument();
  });
});

describe('layer drawing', () => {
  it('picks the design width from the frame', () => {
    expect(designWidthFor('9:16')).toBe(1080);
    expect(designWidthFor('16:9')).toBe(1920);
    expect(designWidthFor('original', { width: 1280, height: 720 })).toBe(1280);
  });

  it('draws only thumbnail text for a thumbnail', async () => {
    fakeCanvas();
    const upload = vi.fn(async () => ({ sha256: 'b'.repeat(64) }));
    const res = await buildLayers(
      'thumbnail',
      { aspect: '9:16', subtitles: { cues: [{ start: 0, end: 1, text: 'x' }], burnIn: true }, overlays: [{ id: 'a', text: 'Titel', position: 'top', size: 'l', style: 'box', color: 'white', onThumbnail: true }, { id: 'b', text: 'Alleen video', position: 'bottom', size: 's', style: 'outline', color: 'white' }] },
      undefined,
      upload,
    );
    expect(res.layers).toEqual([{ sha256: 'b'.repeat(64), kind: 'text', x: 0.5, y: 0.14, timeBase: 'output', start: undefined, end: undefined, onThumbnail: true }]);
    expect(upload).toHaveBeenCalledTimes(1);
  });
});
