import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SF_NO_GUARANTEE, VOICE_SETTINGS_DEFAULT, type Connector, type Monetization, type VideoInsight } from '@sbos/types';
import { api } from '../src/api';
import { ConnectorCenter } from '../src/connectors/ConnectorCenter';
import { GrowthPanel } from '../src/youtube/Growth';

const connector = (over: Partial<Connector>): Connector => ({
  id: 'elevenlabs', name: 'ElevenLabs', role: 'Engelse stem', status: 'setup_required', detail: 'De sleutel staat klaar.', paid: 'paid', cost: '€0,05 per Short', limits: 'Je abonnement', agents: ['video'], skills: [], missing: [], enabled: false, canSwitch: true, canTest: true, dailyLimitUsd: 1, spentTodayUsd: 0, steps: ['Maak een account.'], version: 'API v1', priceModel: 'Per teken', scopes: [], settings: [{ name: 'ELEVENLABS_API_KEY', filled: true }], fallback: 'De stem van je Mac.', canTry: false, ...over,
});

function open(list: Connector[]) {
  vi.spyOn(api, 'connectors').mockResolvedValue(list);
  vi.spyOn(api, 'connectorSettings').mockResolvedValue({ voice: VOICE_SETTINGS_DEFAULT, images: { quality: 'medium' }, eurPerUsd: 1 });
  render(<ConnectorCenter />);
}
/** jsdom does not send a toggle event by itself. */
const unfold = async (name: string) => {
  const d = (await screen.findByText(name)).closest('details')!;
  d.open = true;
  fireEvent(d, new Event('toggle'));
};

afterEach(() => vi.restoreAllMocks());

describe('Connector Setup Center', () => {
  it('shows status, costs and limit, and only your click tests or switches', async () => {
    open([connector({})]);
    const test = vi.spyOn(api, 'testConnector').mockReturnValue(new Promise(() => undefined));
    const update = vi.spyOn(api, 'updateConnector').mockResolvedValue(connector({}));
    expect(await screen.findByText('Setup vereist')).toBeInTheDocument();
    await unfold('ElevenLabs');
    expect(screen.getByText('€0,05 per Short')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Daglimiet in euro/), { target: { value: '0,50' } });
    fireEvent.click(screen.getByRole('button', { name: 'Limiet opslaan' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('elevenlabs', { dailyLimitUsd: 0.5 }));
    fireEvent.click(screen.getByRole('button', { name: 'Aanzetten' }));
    await waitFor(() => expect(update).toHaveBeenCalledWith('elevenlabs', { enabled: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Test verbinding (gratis)' }));
    expect(await screen.findByText('Verbinding testen')).toBeInTheDocument();
    expect(test).toHaveBeenCalledWith('elevenlabs');
  });

  it('names missing settings, and saves stock only after you checked the licence', async () => {
    open([connector({ id: 'pexels', name: 'Pexels', status: 'not_configured', missing: ['PEXELS_API_KEY'], canSwitch: false, canTest: false }), connector({ id: 'openverse', name: 'Openverse', status: 'read_only', paid: 'free', enabled: true, dailyLimitUsd: undefined })]);
    vi.spyOn(api, 'searchStock').mockResolvedValue([{ id: 'o1', provider: 'openverse', kind: 'image', title: 'Old castle', creator: 'Ann', licence: 'CC0', licenceUrl: 'https://example.org/l', sourceUrl: 'https://example.org/p' }]);
    const add = vi.spyOn(api, 'addStock').mockResolvedValue({} as never);
    await unfold('Pexels');
    expect(screen.getByText('PEXELS_API_KEY')).toBeInTheDocument();
    await unfold('Openverse');
    fireEvent.change(screen.getByLabelText(/Zoeken/), { target: { value: 'castle' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoeken' }));
    const save = await screen.findByRole('button', { name: 'Bewaar Old castle' });
    expect(save).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Bron en licentie bekeken' }));
    fireEvent.click(save);
    await waitFor(() => expect(add).toHaveBeenCalledWith({ provider: 'openverse', id: 'o1', kind: 'image', licenceChecked: true }));
  });
});

describe('YouTube Studio: Groei', () => {
  it('shows progress, scenarios without a promise, and where viewers left', async () => {
    const m: Monetization = {
      origin: 'demo', source: 'demo', channel: 'ChronoMischief TV', subscribers: 200, growth: [{ period: 'week', subscribers: 14, views: 700 }],
      tiers: [{ id: 'early', name: 'Vroege toegang', gives: 'Fan-inkomsten', all: [{ id: 'subs', label: 'Abonnees', have: 200, need: 500, unit: 'abonnees' }], oneOf: [{ id: 'hours', label: 'Kijkuren', need: 3000, unit: 'uur', missing: 'Nog niet bekend' }] }],
      scenarios: [{ name: 'Rustig', detail: `Ongeveer 8 maanden. ${SF_NO_GUARANTEE}` }], warnings: [], gaps: [], at: '2026-12-22T09:00:00Z',
    };
    const i: VideoInsight = { videoId: 'v1', title: 'Goose', origin: 'demo', views: 900, retention: 60, curve: [{ at: 0.5, watching: 1 }, { at: 1, watching: 0.5 }], drop: { at: 0.6, atSec: 21, lost: 0.4, scene: 2, line: 'The goose left.' }, gaps: [] };
    vi.spyOn(api, 'ytMonetization').mockResolvedValue(m);
    vi.spyOn(api, 'ytWeekly').mockResolvedValue([]);
    vi.spyOn(api, 'youtubeStats').mockResolvedValue({ connected: true, stats: { videos: [{ id: 'v1', title: 'Goose' }] } } as never);
    vi.spyOn(api, 'ytInsight').mockResolvedValue(i);
    render(<GrowthPanel />);
    expect(await screen.findByText('200 van 500')).toBeInTheDocument();
    expect(screen.getByText('Nog niet bekend')).toBeInTheDocument();
    expect(screen.getAllByText(/geen garantie/).length).toBeGreaterThan(0);
    fireEvent.change(await screen.findByLabelText('Video'), { target: { value: 'v1' } });
    expect(await screen.findByText(/na 0:21, 40% van de kijkers\. Scène 3: The goose left\./)).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /aan het einde kijkt nog 50%/ })).toBeInTheDocument();
  });
});
