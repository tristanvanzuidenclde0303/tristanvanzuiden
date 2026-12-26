import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { SfConnector, SfRun, SfShort } from '@sbos/types';
import { api, ApiError } from '../src/api';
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
  vi.spyOn(api, 'connectors').mockResolvedValue([]);
  vi.spyOn(api, 'assets').mockResolvedValue([]);
  vi.spyOn(api, 'sfGate').mockResolvedValue({ open: false, detail: 'Doe eerst een proef met één Short.' });
  vi.spyOn(api, 'youtubeStats').mockResolvedValue({ connected: true, stats: { title: 'Chrono Mischief TV', subscribers: 0, views: 0, videoCount: 0, origin: 'external', fetchedAt: '' } } as never);
  vi.spyOn(api, 'sfLessons').mockResolvedValue({ canRead: true, series: [{ series: 'myth', count: 4, stayed: 30, verdict: 'pause' }], rules: [{ rule: 'Toon iets vreemds.', proof: 'Bewijs.' }], prompts: [{ name: 'Titel en omslag', does: 'Samen één belofte.' }], own: [{ id: 'abc123', title: 'Caesar', views: 600, publishedAt: '', seconds: 42 }] });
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

  it('shows what works and saves how many people kept watching', async () => {
    show('#/shorts');
    const save = vi.spyOn(api, 'sfStayed').mockResolvedValue({ canRead: true, rules: [], series: [], own: [{ id: 'abc123', title: 'Caesar', views: 600, publishedAt: '', seconds: 42, stayed: 51.6, avgSec: 29 }] });
    fireEvent.click(await screen.findByRole('button', { name: 'Cijfer invullen voor Caesar' }));
    fireEvent.change(screen.getByLabelText('Bleef kijken (%)'), { target: { value: '51.6' } });
    expect(screen.getByText(/Even stoppen/)).toBeTruthy();
    expect(screen.getByText('Titel en omslag')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Serie'), { target: { value: 'myth' } });
    fireEvent.change(screen.getByLabelText('Gemiddeld gekeken (seconden)'), { target: { value: '29' } });
    fireEvent.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(await screen.findByText('51,6%')).toBeTruthy();
    expect(save).toHaveBeenCalledWith({ videoId: 'abc123', stayed: 51.6, avgSec: 29, series: 'myth' });
  });

  it('takes one order, shows real channel numbers as LIVE DATA and names the missing connector', async () => {
    const navigate = show('#/shorts');
    const create = vi.spyOn(api, 'sfCreate').mockResolvedValue(run());
    expect(await screen.findByText('LIVE DATA')).toBeInTheDocument();
    expect(await screen.findByText(/TTS-dienst nodig/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Wat wil je maken?'), { target: { value: 'Maak 3 shorts over ridders' } });
    expect(await screen.findByText(/Doe eerst een proef/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Test met één Short' }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ order: 'Maak 3 shorts over ridders', language: 'en', test: false, useVoice: true, pilot: true, mode: 'budget' }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith('shorts', 'r1'));
  });

  it('never calls demo numbers live', async () => {
    show('#/shorts', undefined, 'demo');
    expect(await screen.findByText('Chrono Mischief TV')).toBeInTheDocument();
    expect(screen.queryByText('LIVE DATA')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start test' })).toBeDisabled();
  });

  it('shows the costs before anything starts', async () => {
    show('#/shorts/r1', run({ status: 'awaiting_approval', step: 'research', shorts: [], estimate: { ...run().estimate, perShort: [0.18, 0.18, 0.18], dayLimit: 3, left: 2, eurPerUsd: 0.934 } }));
    const act = vi.spyOn(api, 'sfAct').mockResolvedValue(run());
    expect(await screen.findByText(/€0,28 tot €0,75/)).toBeInTheDocument();
    for (const [k, v] of [['Short 1', '€0,17'], ['Totaal', '€0,50'], ['Daglimiet', '€2,80'], ['Resterend budget', '€1,87']]) expect(screen.getByText(k).nextElementSibling).toHaveTextContent(v);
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
    fireEvent.click(screen.getByRole('tab', { name: 'Bronnen en feiten' }));
    expect(screen.getByRole('link', { name: 'Bron A' })).toHaveAttribute('href', 'https://example.org/a');
    fireEvent.click(screen.getByRole('tab', { name: 'Titel en tekst' }));
    expect(screen.getByText(/geen gemeten cijfer/)).toBeInTheDocument();
  });

  it('shows what the strict viewer thought, as an estimate, and what works on YouTube now', async () => {
    const grip = { state: 'done' as const, score: 78, before: 52, rewritten: true, leaveAt: 6, why: 'De val is spannend.', fixes: ['Scène 6: maak dit korter.'], retell: 'Een klerk valt.', scores: { clarity: 5, hook: 5, stakes: 4, tension: 4, humor: 3, payoff: 4 } };
    show('#/shorts/r1', run({ shorts: [short({ grip, tempo: { factor: 1.17, from: 2.7, to: 3.16 } })], trends: { query: 'q', origin: 'external', at: '2026-12-22', videos: [{ id: 'v', title: 'A funny king', channel: 'K', views: 1000, publishedAt: '2026-12-01' }] } }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bekijk en pas aan' }));
    const panel = screen.getByRole('region', { name: 'Pakt het verhaal?' });
    expect(panel).toHaveTextContent(/78\/100.*wegvegen bij scène 6.*Spanning 4 van 5.*eerste versie kreeg 52\/100.*maak dit korter.*geen gemeten cijfer/);
    expect(panel).toHaveTextContent('Zo begreep de kijker het: Een klerk valt.');
    expect(screen.getByText(/Automatisch 17% versneld: van 2,7 naar 3,2/)).toBeInTheDocument();
    const choose = vi.spyOn(api, 'sfChoose').mockResolvedValue(run());
    fireEvent.click(screen.getByRole('radio', { name: 'Normaal' }));
    await waitFor(() => expect(choose).toHaveBeenCalledWith('r1', 's1', { tempo: 1 }));
    const redo = vi.spyOn(api, 'sfRedo').mockResolvedValue(run());
    fireEvent.click(screen.getByRole('button', { name: 'Zin van scène 1 zelf schrijven' }));
    fireEvent.change(screen.getByLabelText('Eigen zin voor scène 1'), { target: { value: 'Mijn eigen zin.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gebruik deze zin' }));
    await waitFor(() => expect(redo).toHaveBeenCalledWith('r1', 's1', expect.objectContaining({ part: 'scene', scene: 0, line: 'Mijn eigen zin.' })));
    expect(screen.getByText(/Wat nu werkt bij geschiedenis/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'A funny king' })).toBeInTheDocument();
  });

  it('names the price first and only a yes sends the order again', async () => {
    show('#/shorts/r1', run());
    const redo = vi.spyOn(api, 'sfRedo').mockRejectedValueOnce(new ApiError(409, 'Dit kost ongeveer €0,05. Bevestig dat eerst.')).mockResolvedValue(run());
    fireEvent.click(within(await screen.findByRole('article', { name: 'Short 1: De emmer' })).getByRole('button', { name: 'Bekijk en pas aan' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stem opnieuw' }));
    expect(await screen.findByText('Dit kost ongeveer €0,05.')).toBeInTheDocument();
    expect(redo).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ja, doe dit' }));
    await waitFor(() => expect(redo).toHaveBeenLastCalledWith('r1', 's1', { part: 'voice', costOk: true }));
  });

  it('shows the report, facts, rights and your own checks, and readies an approved Short for YouTube', async () => {
    const s = short({
      review: 'approved',
      facts: { state: 'ok', issues: [], summary: 'Alles klopt met de bronnen.', strongest: 1, claims: [{ text: 'De emmer is een legende.', kind: 'legend', sources: [1] }] },
      rights: [{ what: 'Stem', origin: 'Mac', licence: 'Persoonlijk gebruik', ok: false }],
      policy: [{ id: 'reuse', label: 'Eigen werk', state: 'ok', detail: 'Zelf getekend' }],
      thumbnailTexts: ['WAT', 'NEE'],
    });
    show('#/shorts/r1', run({ shorts: [s] }));
    const confirm = vi.spyOn(api, 'sfConfirm').mockResolvedValue(run());
    const ready = vi.spyOn(api, 'sfToYouTube').mockResolvedValue(run());
    const choose = vi.spyOn(api, 'sfChoose').mockResolvedValue(run());
    fireEvent.click(await screen.findByRole('button', { name: 'Bekijk en pas aan' }));
    expect(within(screen.getByRole('list', { name: 'Kwaliteitscontrole' })).getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('Approval vereist')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Titel en tekst' }));
    fireEvent.click(screen.getByRole('radio', { name: 'NEE' }));
    await waitFor(() => expect(choose).toHaveBeenCalledWith('r1', 's1', { thumbnailIndex: 1 }));
    fireEvent.click(screen.getByRole('tab', { name: 'Bronnen en feiten' }));
    expect(screen.getByText('legende')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Muziek en rechten' }));
    expect(screen.getByText('mag niet op YouTube')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Controle' }));
    expect(screen.getByText(/geen garantie/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: /uitspraak klopt/ }));
    await waitFor(() => expect(confirm).toHaveBeenCalledWith('r1', 's1', 'pronunciation', true));
    fireEvent.click(screen.getByRole('button', { name: 'Klaarzetten voor YouTube' }));
    await waitFor(() => expect(ready).toHaveBeenCalledWith('r1', 's1'));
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
    expect(captionPx(400)).toBe(88);
    expect(captionPx(1200)).toBe(66);
  });
});
