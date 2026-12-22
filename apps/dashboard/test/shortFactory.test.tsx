import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SfConnector, SfRun, SfShort } from '@sbos/types';
import { api } from '../src/api';
import { ShortFactory } from '../src/shorts/ShortFactory';
import { captionPx } from '../src/shorts/draw';

const short = (over: Partial<SfShort> = {}): SfShort => ({
  id: 's1',
  ideaId: 'i1',
  angle: 'hoek',
  titles: ['De emmer', 'B', 'C', 'D', 'E'],
  titleIndex: 0,
  hooks: [{ text: 'Hook een', score: 90, why: 'sterk' }, { text: 'Hook twee', score: 80, why: 'ok' }, { text: 'Hook drie', score: 70, why: 'ok' }],
  hookIndex: 0,
  scenes: [{ line: 'Hook een', text: '1 EMMER', visual: 'Een ridder.', setting: 'castle', figures: [{ role: 'knight', expression: 'happy', action: 'idle', side: 'center', prop: 'none' }], camera: 'static', sfx: 'pop', durationSec: 3 }],
  descriptions: ['d1', 'd2', 'd3'],
  hashtags: ['#a'],
  thumbnailText: 'WAT',
  seoScore: 70,
  retentionScore: 60,
  scoreWhy: 'Inschatting.',
  why: 'Sterk.',
  sources: [1],
  facts: { state: 'ok', issues: [] },
  voice: { state: 'done', detail: 'Teststem', provider: 'Mac' },
  captions: [],
  render: { state: 'done', assetId: 'v1', posterId: 'p1', subtitlesId: 't1', durationSec: 40 },
  earlier: [],
  checks: [{ id: 'length', label: 'Lengte', state: 'ok', detail: '40 seconden' }],
  review: 'pending',
  warnings: ['De teststem mag niet in een gepubliceerde video.'],
  version: 1,
  ...over,
});

const run = (over: Partial<SfRun> = {}): SfRun => ({
  id: 'r1',
  order: 'Maak 3 shorts over ridders',
  topic: 'ridders',
  count: 3,
  language: 'nl',
  test: false,
  useVoice: true,
  status: 'review',
  step: 'review',
  sources: [{ title: 'Bron A', url: 'https://example.org/a', strength: 'check' }],
  ideas: [],
  shorts: [short(), short({ id: 's2', titles: ['Twee', 'B', 'C', 'D', 'E'], checks: [{ id: 'bounds', label: 'Tekst in beeld', state: 'fail', detail: 'buiten beeld' }] }), short({ id: 's3', titles: ['Drie', 'B', 'C', 'D', 'E'] })],
  estimate: { low: 0.3, high: 0.8, limit: 0.5, lines: [{ label: 'Research', usd: 0.2 }], warnings: ['Dit kan boven je limiet per opdracht ($0.50) komen.'] },
  log: [{ at: '2026-12-22T09:00:00Z', text: 'Opdracht gelezen.' }],
  origin: 'model',
  createdAt: '2026-12-22T09:00:00Z',
  updatedAt: '2026-12-22T09:00:00Z',
  ...over,
});

const connectors: SfConnector[] = [{ id: 'voice', label: 'Voice-over (TTS)', paid: 'paid', state: 'test_only', detail: 'Voor publicatie is een TTS-dienst nodig.' }];

function show(path: string, r?: SfRun, mode: 'live' | 'demo' = 'live') {
  window.location.hash = path;
  vi.spyOn(api, 'sfRuns').mockResolvedValue(r ? [r] : []);
  vi.spyOn(api, 'sfConnectors').mockResolvedValue(connectors);
  vi.spyOn(api, 'youtubeStats').mockResolvedValue({ connected: true, stats: { title: 'Chrono Mischief TV', subscribers: 0, views: 0, videoCount: 0, origin: 'external', fetchedAt: '' } } as never);
  vi.spyOn(api, 'videoAssetUrl').mockResolvedValue('blob:x');
  if (r) vi.spyOn(api, 'sfRun').mockResolvedValue(r);
  const navigate = vi.fn();
  render(<ShortFactory health={undefined} status={{} as never} mode={mode} navigate={navigate} />);
  return navigate;
}

describe('Short Factory page', () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    window.location.hash = '';
  });

  it('takes one order, shows real channel numbers as LIVE DATA and names the missing connector', async () => {
    const navigate = show('#/shorts');
    const create = vi.spyOn(api, 'sfCreate').mockResolvedValue(run());
    expect(await screen.findByText('LIVE DATA')).toBeInTheDocument();
    expect(await screen.findByText(/TTS-dienst nodig/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Wat wil je maken?'), { target: { value: 'Maak 3 shorts over ridders' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bekijk plan en kosten' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ order: 'Maak 3 shorts over ridders', language: 'nl', test: false, useVoice: true }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('shorts', 'r1'));
  });

  it('never calls demo numbers live', async () => {
    show('#/shorts', undefined, 'demo');
    expect(await screen.findByText('Chrono Mischief TV')).toBeInTheDocument();
    expect(screen.queryByText('LIVE DATA')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start test' })).toBeDisabled();
  });

  it('shows the costs before anything starts', async () => {
    show('#/shorts/r1', run({ status: 'awaiting_approval', step: 'research', shorts: [] }));
    const act = vi.spyOn(api, 'sfAct').mockResolvedValue(run());
    expect(await screen.findByText(/\$0,30 tot \$0,80/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar Kosten' })).toHaveAttribute('href', '#/costs');
    expect(act).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Vraag goedkeuring aan' }));
    await waitFor(() => expect(act).toHaveBeenCalledWith('r1', 'start'));
  });

  it('shows three Shorts to judge, blocks one with an error and offers no upload', async () => {
    show('#/shorts/r1', run());
    const review = vi.spyOn(api, 'sfReview').mockResolvedValue(run());
    const first = await screen.findByRole('article', { name: 'Short 1: De emmer' });
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(within(screen.getByRole('article', { name: 'Short 2: Twee' })).getByRole('button', { name: 'Goedkeuren' })).toBeDisabled();
    expect(screen.getByText(/YouTube-upload vereist nog Google OAuth\./)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /upload|publiceer/i })).toBeNull();
    fireEvent.click(within(first).getByRole('button', { name: 'Goedkeuren' }));
    await waitFor(() => expect(review).toHaveBeenCalledWith('r1', 's1', 'approved'));
  });

  it('remakes only the part you choose, with your wish', async () => {
    show('#/shorts/r1', run());
    const redo = vi.spyOn(api, 'sfRedo').mockResolvedValue(run());
    fireEvent.click(within(await screen.findByRole('article', { name: 'Short 1: De emmer' })).getByRole('button', { name: 'Bekijk en pas aan' }));
    expect(screen.getByText('De teststem mag niet in een gepubliceerde video.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Wens voor de nieuwe versie/), { target: { value: 'droger' } });
    fireEvent.click(screen.getByRole('button', { name: 'Scène 1 opnieuw' }));
    await waitFor(() => expect(redo).toHaveBeenCalledWith('r1', 's1', { part: 'scene', scene: 0, note: 'droger' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Bronnen' }));
    expect(screen.getByRole('link', { name: 'Bron A' })).toHaveAttribute('href', 'https://example.org/a');
    fireEvent.click(screen.getByRole('tab', { name: 'Titel en tekst' }));
    expect(screen.getByText(/geen gemeten cijfer/)).toBeInTheDocument();
  });

  it('asks before deleting an order', async () => {
    show('#/shorts/r1', run());
    const del = vi.spyOn(api, 'sfDelete').mockResolvedValue({ deleted: true });
    fireEvent.click(await screen.findByRole('button', { name: 'Opdracht verwijderen', hidden: true }));
    expect(del).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ja, verwijder', hidden: true }));
    await waitFor(() => expect(del).toHaveBeenCalledWith('r1'));
  });

  it('gives very long words smaller letters instead of cutting them off', () => {
    expect(captionPx(400)).toBe(74);
    expect(captionPx(1200)).toBe(55);
  });
});
