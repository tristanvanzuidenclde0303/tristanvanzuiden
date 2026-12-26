import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { z } from 'zod';
import { ElevenLabsVoice, OpenAiImages, OpenverseStock, PexelsStock, downloadStock, imageUsd, voiceUsd, type CartoonEngine, type ElevenLabsVoiceInfo, type Env, type ModelProvider, type StockFile, type StockProvider, type VoiceProvider } from '@sbos/providers';
import { JARVIS, jarvisText,
  BILLING_ANTHROPIC,
  BILLING_OTHER,
  CONNECTOR_IDS,
  IMAGE_QUALITIES,
  VOICE_MODELS,
  VOICE_SETTINGS_DEFAULT,
  VOICE_STYLES,
  eur,
  type AgentId,
  type Asset,
  type Connector,
  type ConnectorId,
  type ConnectorSettings,
  type ConnectorStatus,
  type SecretCheck,
  type StockItem,
  type YouTubeConnection,
} from '@sbos/types';
import type { BlobStore } from '../store/BlobStore';
import type { BrainStore } from '../store/BrainStore';
import type { AssetService } from './assets';
import type { Load } from './costPlan';
import { BudgetError, currentMode, type UsageService } from './usage';

const run = promisify(execFile);

export class ConnectorError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 | 422 | 502 = 400,
  ) {
    super(message);
  }
}

interface Saved {
  id: 'connectors';
  on: Partial<Record<ConnectorId, boolean>>;
  limits: Partial<Record<ConnectorId, number>>;
  tests: Partial<Record<ConnectorId, NonNullable<Connector['lastTest']>>>;
  settings: ConnectorSettings;
}

interface Deps {
  store: BrainStore;
  usage: UsageService;
  env: Env;
  model: ModelProvider;
  engine: CartoonEngine;
  /** The voice of this computer; undefined when it has none. */
  localVoice?: VoiceProvider;
  assets: AssetService;
  assetBlobs: BlobStore;
  youtube: { check(): Promise<{ state: string; detail: string }>; hasKey: boolean };
  youtubeConnection(): Promise<YouTubeConnection>;
  now: () => Date;
  demo: boolean;
  /** Tests give their own; the app uses the real internet. */
  fetchImpl?: typeof fetch;
  resolve?: (host: string) => Promise<string[]>;
  /** The project folder, to check that .env stays out of Git. */
  repoDir?: string;
}

/** Exactly these may be switched on and off here. Paid ones start off; free ones that need nothing start on. */
const SWITCH: Partial<Record<ConnectorId, boolean>> = { 'mac-voice': true, elevenlabs: false, 'openai-images': false, openverse: true, pexels: true, 'youtube-public': true };
const PAID_IDS = ['elevenlabs', 'openai-images'] as const;
type PaidId = (typeof PAID_IDS)[number];
const isPaid = (id: ConnectorId): id is PaidId => (PAID_IDS as readonly string[]).includes(id);
const DAY_LIMIT_USD = 1;

const ENV_NAMES: Partial<Record<ConnectorId, string[]>> = {
  model: ['ANTHROPIC_API_KEY'],
  elevenlabs: ['ELEVENLABS_API_KEY'],
  'openai-images': ['OPENAI_API_KEY'],
  pexels: ['PEXELS_API_KEY'],
  'youtube-public': ['YOUTUBE_API_KEY', 'YOUTUBE_CHANNEL_ID'],
  'youtube-oauth': ['YOUTUBE_OAUTH_CLIENT_ID', 'YOUTUBE_OAUTH_CLIENT_SECRET'],
};

type Fixed = Pick<Connector, 'priceModel' | 'scopes' | 'fallback' | 'billing'>;
const FREE: Pick<Fixed, 'priceModel' | 'scopes'> = { priceModel: 'Gratis', scopes: [] };
const bill = (provider: string, url: string, note = BILLING_OTHER) => ({ provider, url, note });
/** What never changes about a service: how it is paid, which rights it asks and what happens without it. */
const FIXED: Record<ConnectorId, Fixed> = {
  model: { priceModel: 'Per token, plus een vast bedrag per webzoekopdracht', scopes: [], fallback: 'Een goedkoper Claude-model, en gratis zoeken via Wikipedia. Zonder taalmodel werkt alleen een testopdracht.', billing: bill('Anthropic', 'https://platform.claude.com/settings/billing', BILLING_ANTHROPIC) },
  ffmpeg: { ...FREE, fallback: 'Geen: zonder montage is er geen video.' },
  cartoon: { ...FREE, fallback: 'Niet nodig, zit altijd in de app.' },
  'mac-voice': { ...FREE, fallback: 'De tekst van de voice-over wordt bewaard en de Short krijgt alleen ondertitels.' },
  elevenlabs: { priceModel: 'Per teken, uit het tegoed van je abonnement', scopes: [], fallback: 'De gratis stem van je Mac (alleen voor previews), of alleen tekst.', billing: bill('ElevenLabs', 'https://elevenlabs.io/app/subscription') },
  'openai-images': { priceModel: 'Per beeld, afhankelijk van de kwaliteit', scopes: [], fallback: 'De eigen tekeningen van de app, of vrij stockbeeld.', billing: bill('OpenAI', 'https://platform.openai.com/settings/organization/billing/overview') },
  openverse: { ...FREE, fallback: 'De eigen tekeningen van de app.' },
  pexels: { ...FREE, fallback: 'Openverse, zonder account.' },
  'own-sounds': { ...FREE, fallback: 'Niet nodig, zit altijd in de app.' },
  'youtube-public': { ...FREE, fallback: 'Zonder vergelijking met populaire video’s. De Growth Agent schat dan alleen zelf.' },
  'youtube-oauth': { ...FREE, scopes: ['Kanaalgegevens lezen', 'Kijkcijfers lezen', 'Uploaden (alleen als jij dat apart aanvinkt)', 'Publiceren (alleen als jij dat apart aanvinkt)'], fallback: 'Je downloadt de video en uploadt hem zelf in YouTube Studio.' },
  'ai-video': { priceModel: 'Per seconde video', scopes: [], fallback: 'Tekeningen met zoom, pan, beweging en effecten door FFmpeg.' },
};
const TRY_LINE = 'Welcome to ChronoMischief TV. History is stranger than you think.';

export const connectorSettingsSchema = z
  .object({
    voice: z
      .object({
        model: z.enum(VOICE_MODELS.map((m) => m.id) as [(typeof VOICE_MODELS)[number]['id'], ...(typeof VOICE_MODELS)[number]['id'][]]),
        voiceId: z.string().regex(/^[A-Za-z0-9]{8,40}$/, 'Dit is geen geldige stem.').optional(),
        voiceName: z.string().trim().max(80).optional(),
        style: z.enum(VOICE_STYLES),
        speed: z.number().min(0.7).max(1.2),
        pauseSec: z.number().min(0.1).max(1),
        say: z.array(z.object({ word: z.string().trim().min(1).max(60), as: z.string().trim().min(1).max(80) })).max(50),
      })
      .partial(),
    images: z.object({ quality: z.enum(IMAGE_QUALITIES) }),
    eurPerUsd: z.number().min(0.5).max(1.5),
  })
  .partial()
  .strict();

/**
 * Connector Setup Center: which services the Shorts workflow may use. Keys stay in .env and are never returned,
 * only whether a name is filled in. A paid service works only after you filled in the key, switched it on and
 * approved the costs of an order; it stops at its own daily limit and at your total budget.
 */
export class ConnectorService {
  private readonly eleven?: ElevenLabsVoice;
  private readonly openai?: OpenAiImages;
  private readonly stock: Partial<Record<StockItem['provider'], StockProvider>>;

  constructor(private readonly deps: Deps) {
    const { env, fetchImpl, demo } = deps;
    // Demo Mode never touches your accounts, also when the keys are there.
    const key = (name: string) => (demo ? undefined : env[name]?.trim() || undefined);
    const paid = (id: PaidId) => ({
      before: async (usd: number) => (await deps.usage.hold(() => ({ usd, service: id, serviceLeft: this.assertMaySpend(id, usd) }))).release,
      booked: (model: string, usd: number) => void deps.usage.recordService(`${id}:${model}`, usd, id === 'elevenlabs' ? 'Voice-over' : 'AI-beeld'),
    });
    const el = key('ELEVENLABS_API_KEY');
    if (el) this.eleven = new ElevenLabsVoice({ apiKey: el, settings: () => this.settings().voice, fetchImpl, ...paid('elevenlabs') });
    const oa = key('OPENAI_API_KEY');
    if (oa) this.openai = new OpenAiImages({ apiKey: oa, model: env.OPENAI_IMAGE_MODEL?.trim() || undefined, fetchImpl, ...paid('openai-images') });
    const px = key('PEXELS_API_KEY');
    this.stock = demo ? {} : { openverse: new OpenverseStock(fetchImpl), ...(px ? { pexels: new PexelsStock(px, fetchImpl) } : {}) };
  }

  // ---- stored choices ----
  private saved(): Saved {
    const s = this.deps.store.getDocument<Saved>('settings', 'connectors');
    return {
      id: 'connectors',
      on: s?.on ?? {},
      limits: s?.limits ?? {},
      tests: s?.tests ?? {},
      settings: { voice: { ...VOICE_SETTINGS_DEFAULT, ...s?.settings?.voice }, images: { quality: s?.settings?.images?.quality ?? 'low' }, eurPerUsd: s?.settings?.eurPerUsd ?? 0.934 },
    };
  }

  private put(change: (s: Saved) => Partial<Saved>): Saved {
    const s = this.saved();
    return this.deps.store.putDocument<Saved>('settings', { ...s, ...change(s) });
  }

  settings(): ConnectorSettings {
    return this.saved().settings;
  }

  updateSettings(patch: z.infer<typeof connectorSettingsSchema>): ConnectorSettings {
    return this.put((s) => ({ settings: { voice: { ...s.settings.voice, ...patch.voice }, images: patch.images ?? s.settings.images, eurPerUsd: patch.eurPerUsd ?? s.settings.eurPerUsd } })).settings;
  }

  isOn(id: ConnectorId): boolean {
    return id in SWITCH ? (this.saved().on[id] ?? SWITCH[id]!) : true;
  }

  private limit(id: PaidId): number {
    return this.saved().limits[id] ?? DAY_LIMIT_USD;
  }

  /** Checked right before every paid call. Returns what is left of the daily limit of this service. */
  private assertMaySpend(id: PaidId, usd: number): number {
    if (!this.isOn(id)) throw new BudgetError('Deze betaalde dienst staat uit in Settings. Er is niets uitgegeven.');
    this.deps.usage.assertRoomFor(usd);
    const spent = this.deps.usage.serviceToday(id);
    if (spent + usd > this.limit(id)) throw new BudgetError(`De daglimiet van deze dienst (${eur(this.limit(id), this.settings().eurPerUsd)}) is bereikt. Er is niets uitgegeven. Verhoog hem in Settings of ga morgen verder.`);
    return this.limit(id) - spent;
  }

  // ---- what the Short Factory uses ----
  /** The voice for new work: your paid voice when it is switched on and ready, otherwise the one of this computer. */
  voice(): VoiceProvider | undefined {
    if (currentMode() !== 'free' && this.eleven && this.isOn('elevenlabs') && this.settings().voice.voiceId) return this.eleven;
    return this.freeVoice();
  }

  freeVoice(): VoiceProvider | undefined {
    return this.isOn('mac-voice') ? this.deps.localVoice : undefined;
  }

  images(): OpenAiImages | undefined {
    return this.isOn('openai-images') ? this.openai : undefined;
  }

  // ---- the list ----
  async list(): Promise<Connector[]> {
    const { deps } = this;
    const saved = this.saved();
    const [model, ffmpeg, mac, yt, oauth] = await Promise.all([
      deps.model.check().catch((e: Error) => ({ state: 'error', detail: e.message })),
      deps.engine.available(),
      deps.localVoice?.voiceFor('en').catch(() => undefined),
      deps.youtube.hasKey && !deps.demo ? deps.youtube.check().catch((e: Error) => ({ state: 'error', detail: e.message })) : undefined,
      deps.youtubeConnection(),
    ]);
    let budgetProblem: string | undefined;
    try {
      deps.usage.assertWithinBudget();
    } catch (err) {
      budgetProblem = (err as Error).message;
    }
    const rate = saved.settings.eurPerUsd;
    const make = (id: ConnectorId, x: { name: string; role: string; status: ConnectorStatus; detail: string; paid: Connector['paid']; cost: string; limits: string; agents: AgentId[]; skills?: string[]; canTest?: boolean; steps?: string[]; link?: string }): Connector => ({
      id,
      skills: [],
      steps: [],
      ...x,
      ...FIXED[id],
      version: this.version(id),
      usdPerUse: this.usdPerUse(id),
      settings: (ENV_NAMES[id] ?? []).map((name) => ({ name, filled: !deps.demo && !!deps.env[name]?.trim() })),
      canTry: !deps.demo && ((id === 'model' && model.state === 'connected') || (isPaid(id) && x.status === 'connected')),
      missing: deps.demo ? [] : (ENV_NAMES[id] ?? []).filter((n) => !deps.env[n]?.trim()),
      enabled: this.isOn(id) && x.status !== 'not_configured',
      canSwitch: id in SWITCH && x.status !== 'not_configured',
      canTest: (x.canTest ?? true) && x.status !== 'not_configured' && !deps.demo,
      ...(isPaid(id) ? { dailyLimitUsd: this.limit(id), spentTodayUsd: deps.usage.serviceToday(id) } : {}),
      lastTest: saved.tests[id],
    });
    /** Same rules for every service with a key: no key, switched off, blocked by costs, last test failed, fine. */
    const keyed = (id: ConnectorId, has: boolean, ready?: string): { status: ConnectorStatus; detail: string } => {
      if (deps.demo) return { status: 'not_configured', detail: 'Demo Mode gebruikt nooit je eigen accounts.' };
      const t = saved.tests[id];
      if (!has) return { status: 'not_configured', detail: 'Zet eerst je eigen sleutel in .env en herstart de app.' };
      if (t && !t.ok) return { status: /niet bereikbaar/.test(t.detail) ? 'offline' : 'error', detail: t.detail };
      if (ready) return { status: 'setup_required', detail: ready };
      if (!this.isOn(id)) return { status: 'setup_required', detail: 'De sleutel staat klaar. De dienst staat uit tot jij hem aanzet.' };
      if (isPaid(id) && (budgetProblem || deps.usage.serviceToday(id) >= this.limit(id))) return { status: 'cost_blocked', detail: budgetProblem ?? 'De daglimiet van deze dienst is bereikt.' };
      return { status: 'connected', detail: t?.detail ?? 'Staat aan. Nog niet getest.' };
    };
    const v = saved.settings.voice;
    const modelOk = model.state === 'connected' || deps.demo;
    return [
      make('model', {
        name: 'Claude (research en scripts)', role: 'Zoekt bronnen, bedenkt ideeën, schrijft de Engelse scripts en controleert de feiten.', paid: 'paid',
        status: budgetProblem && !deps.demo ? 'cost_blocked' : modelOk ? 'connected' : model.state === 'not_configured' ? 'not_configured' : 'error',
        detail: deps.demo ? 'Demo Mode gebruikt vaste voorbeeldtekst (DEMO DATA).' : (budgetProblem ?? model.detail),
        cost: 'Per gebruik, plus $0,01 per zoekopdracht', limits: 'Je dag- en maandbudget en de limiet per opdracht, onder Kosten', agents: ['youtube', 'research'], skills: ['content-writer', 'research-assistant'],
      }),
      make('ffmpeg', {
        name: 'FFmpeg (montage)', role: 'Zet tekeningen, stem, geluid en ondertitels samen tot één verticale video.', paid: 'free', status: ffmpeg ? 'connected' : 'setup_required',
        detail: ffmpeg ? 'Draait op deze computer.' : 'FFmpeg is niet gevonden.', cost: 'Gratis', limits: 'Geen', agents: ['video'], skills: ['video-editor'], steps: ffmpeg ? [] : ['Open Terminal.', 'Voer uit: brew install ffmpeg', 'Herstart de app.'],
      }),
      make('cartoon', { name: 'ChronoMischief-tekenaar', role: 'Tekent de poppetjes, decors en bewegingen in jouw eigen stijl.', paid: 'free', status: 'connected', detail: 'Ingebouwd. De beelden zijn origineel en van jou.', cost: 'Gratis', limits: 'Je browser moet open zijn tijdens het tekenen', agents: ['video'], skills: ['video-editor'], canTest: false }),
      make('mac-voice', {
        name: 'Stem van je Mac', role: 'Engelse teststem om previews te beoordelen.', paid: 'free', status: mac ? (this.isOn('mac-voice') ? 'connected' : 'setup_required') : 'offline',
        detail: mac ? `${mac}. Alleen voor previews: Apple staat deze stem niet toe in een gepubliceerde video.` : 'Deze computer heeft geen Engelse stem.', cost: 'Gratis', limits: 'Alleen persoonlijk gebruik, niet publiceren', agents: ['video'],
      }),
      make('elevenlabs', {
        name: 'ElevenLabs (Engelse voice-over)', role: 'Natuurlijke Engelse stem met stijl, tempo, pauzes en eigen uitspraak.', paid: 'paid', ...keyed('elevenlabs', !!this.eleven, v.voiceId ? undefined : 'Kies een stem uit je eigen account.'),
        cost: `Ongeveer ${eur(0.05, rate)} per Short, uit het tegoed van je abonnement`, limits: 'Gratis abonnement: niet-commercieel, dus alleen preview. Voor YouTube heb je een betaald abonnement nodig.', agents: ['video', 'youtube'],
        steps: ['Maak zelf een account op elevenlabs.io en kies een abonnement met commerciële rechten.', 'Maak een API-sleutel met alleen: Text to Speech, Voices (lezen) en User (lezen).', 'Zet hem in .env achter ELEVENLABS_API_KEY= en herstart de app.', 'Test hier de verbinding, kies een stem en zet de dienst aan.'], link: 'https://elevenlabs.io/app/settings/api-keys',
      }),
      make('openai-images', {
        name: 'OpenAI (AI-achtergronden)', role: 'Maakt achtergronden en voorwerpen in jouw stijl. De poppetjes blijft de app zelf tekenen.', paid: 'paid', ...keyed('openai-images', !!this.openai),
        cost: `Ongeveer ${eur(0.005, rate)} tot ${eur(0.17, rate)} per beeld (schatting: OpenAI noemt geen vaste prijs voor de nieuwste modellen)`, limits: 'Hooguit 3 beelden per Short', agents: ['video', 'asset-rights'],
        steps: ['Maak zelf een account op platform.openai.com en zet daar een lage maandlimiet.', 'Maak een API-sleutel voor alleen afbeeldingen.', 'Zet hem in .env achter OPENAI_API_KEY= en herstart de app.', 'Test hier de verbinding en zet de dienst aan.'], link: 'https://platform.openai.com/api-keys',
      }),
      make('openverse', {
        name: 'Openverse (vrije beelden en muziek)', role: 'Zoekt beelden, muziek en geluiden met een open licentie.', paid: 'free', ...(deps.demo ? keyed('openverse', false) : saved.tests.openverse?.ok === false ? keyed('openverse', true) : { status: this.isOn('openverse') ? ('read_only' as const) : ('setup_required' as const), detail: this.isOn('openverse') ? 'Klaar voor gebruik, zonder account.' : 'Staat uit.' }),
        cost: 'Gratis', limits: 'Alleen CC0, publiek domein en CC BY. Ongeveer 10 zoekopdrachten per dag', agents: ['asset-rights', 'video'],
      }),
      make('pexels', {
        name: 'Pexels (stockfoto’s)', role: 'Gratis foto’s als achtergrond.', paid: 'free_key', ...keyed('pexels', !!this.stock.pexels), cost: 'Gratis, met eigen sleutel', limits: '200 aanvragen per uur', agents: ['asset-rights', 'video'],
        steps: ['Maak zelf een gratis account op pexels.com.', 'Vraag een API-sleutel aan op pexels.com/api.', 'Zet hem in .env achter PEXELS_API_KEY= en herstart de app.'], link: 'https://www.pexels.com/api/',
      }),
      make('own-sounds', { name: 'Muziek en geluidseffecten', role: 'Eigen effecten en ritme van de app, of muziek uit je Asset Library.', paid: 'free', status: 'connected', detail: 'Ingebouwd. Geluid met onbekende rechten wordt geweigerd.', cost: 'Gratis', limits: 'Alleen geluid dat commercieel gebruikt mag worden', agents: ['video', 'asset-rights'], canTest: false }),
      make('youtube-public', {
        name: 'YouTube openbare cijfers', role: 'Leest je openbare kanaalcijfers en wat er rond een onderwerp al populair is.', paid: 'free',
        status: !yt ? 'not_configured' : yt.state === 'connected' ? 'read_only' : 'error', detail: yt?.detail ?? (deps.demo ? 'Demo Mode gebruikt nooit je eigen accounts.' : 'Vul je API-sleutel en kanaal-id in.'),
        cost: 'Gratis', limits: '100 zoekopdrachten en 10.000 eenheden per dag', agents: ['youtube', 'analytics'],
      }),
      make('youtube-oauth', {
        name: 'YouTube met Google-login', role: 'Kijktijd en retentie lezen, en na jouw goedkeuring uploaden en publiceren.', paid: 'free',
        status: deps.demo || (!oauth.oauthConfigured && !oauth.signedIn) ? 'not_configured' : !oauth.signedIn ? 'setup_required' : oauth.canUpload ? 'connected' : 'read_only', detail: oauth.detail,
        cost: 'Gratis', limits: '100 uploads per dag. Elke upload en publicatie vraagt je goedkeuring', agents: ['youtube', 'analytics'],
        steps: ['Open console.cloud.google.com en maak een project.', 'Zet "YouTube Data API v3" en "YouTube Analytics API" aan.', 'Maak een OAuth-client van het type "Web application" met redirect http://127.0.0.1:8787/api/youtube/oauth/callback', 'Zet de twee waarden in .env (YOUTUBE_OAUTH_CLIENT_ID en YOUTUBE_OAUTH_CLIENT_SECRET) en herstart de app.', 'Klik in YouTube Studio → Kanaal op Inloggen met Google.'], link: 'https://console.cloud.google.com/apis/credentials',
      }),
      make('ai-video', { name: 'AI-video (optioneel)', role: 'Bewegende AI-beelden.', paid: 'paid', status: 'not_configured', detail: 'Niet nodig: tekeningen, zooms, pans, effecten en ondertitels maken al een complete Short.', cost: 'Afhankelijk van de dienst', limits: 'Nog geen dienst gekoppeld', agents: ['video'], canTest: false }),
    ];
  }

  private version(id: ConnectorId): string {
    const { deps } = this;
    const voice = this.settings().voice.model;
    const names: Partial<Record<ConnectorId, string>> = {
      model: deps.model.models ? Object.values(deps.model.models).join(', ') : 'Claude',
      ffmpeg: 'FFmpeg op deze computer',
      'mac-voice': 'Stem van macOS',
      elevenlabs: `API v1, ${VOICE_MODELS.find((m) => m.id === voice)?.label ?? voice}`,
      'openai-images': `API v1, ${deps.env.OPENAI_IMAGE_MODEL?.trim() || 'gpt-image-2.6-flare'}`,
      openverse: 'API v1',
      pexels: 'API v1',
      'youtube-public': 'Data API v3',
      'youtube-oauth': 'Data API v3 en Analytics API v2',
      'ai-video': 'Nog niet gekoppeld',
    };
    return names[id] ?? 'Ingebouwd';
  }

  private usdPerUse(id: ConnectorId): Connector['usdPerUse'] {
    const s = this.settings();
    if (id === 'elevenlabs') return { low: voiceUsd(400, s.voice.model), high: voiceUsd(1000, s.voice.model), per: 'per Short' };
    if (id === 'openai-images') return { low: imageUsd(s.images.quality), high: imageUsd(s.images.quality) * 1.6, per: 'per beeld' };
    if (id === 'model') return { low: 0.001, high: 0.2, per: 'per tekst' };
    return FIXED[id].priceModel === 'Gratis' ? { low: 0, high: 0, per: 'altijd' } : undefined;
  }

  // ---- billing, secrets and a real try ----
  /** What the provider itself tells about your credit. Most keep that behind their own login. */
  async billing(id: ConnectorId): Promise<{ text: string; checked: boolean }> {
    if (id === 'elevenlabs' && this.eleven) {
      const p = await this.eleven.plan().catch((e: Error) => {
        throw new ConnectorError(e.message, 502);
      });
      return { checked: true, text: `Abonnement ${p.tier}: nog ${Math.max(0, p.limit - p.used).toLocaleString('nl-NL')} van ${p.limit.toLocaleString('nl-NL')} tekens deze periode.` };
    }
    const b = FIXED[id].billing;
    if (!b) return { checked: true, text: 'Deze connector is gratis. Er is niets te betalen.' };
    return { checked: false, text: `${b.provider} geeft het tegoed niet door aan apps. Bekijk het zelf op de officiële betaalpagina.` };
  }

  /** Looks at Git, never at what is in the file. */
  async secretCheck(): Promise<SecretCheck> {
    const cwd = this.deps.repoDir;
    const git = (...args: string[]) => run('git', args, { cwd, timeout: 10_000 }).then((r) => r.stdout.trim(), () => undefined);
    const inRepo = cwd ? (await git('rev-parse', '--is-inside-work-tree')) === 'true' : false;
    const points = [
      { label: '.env staat op de lijst die Git overslaat', ok: inRepo && !!(await git('check-ignore', '.env')) },
      { label: '.env zit niet in Git', ok: inRepo && (await git('ls-files', '.env')) === '' },
      { label: '.env is nooit eerder in Git gezet', ok: inRepo && (await git('log', '--all', '--oneline', '-1', '--', '.env')) === '' },
      { label: 'Er is een .env.example zonder echte sleutels', ok: !!cwd && existsSync(join(cwd, '.env.example')) },
    ];
    return { ok: points.every((p) => p.ok), points };
  }

  tryLoad(id: string): Load {
    const s = this.settings();
    if (id === 'model') return { action: 'Claude proberen met één zin', connectors: [], calls: [{ label: 'Eén zin schrijven', tier: 'fast', in: [30, 100], out: 400 }] };
    if (id === 'elevenlabs') return { action: 'Stem proberen met één zin', connectors: ['ElevenLabs'], audioSec: 5, lines: [{ label: 'Eén zin inspreken', low: voiceUsd(TRY_LINE.length, s.voice.model), high: voiceUsd(TRY_LINE.length, s.voice.model) }] };
    if (id === 'openai-images') return { action: 'Eén proefachtergrond maken', connectors: ['OpenAI-beelden'], images: 1, lines: [{ label: 'Eén AI-beeld', low: imageUsd('low'), high: imageUsd('low') * 1.6 }] };
    return { action: 'Connector proberen' };
  }

  /** What reading this answer aloud costs. */
  sayLoad(text: string): Load {
    const usd = voiceUsd(jarvisText(text).length, JARVIS.model);
    return { action: 'Antwoord voorlezen met de Jarvis-stem', connectors: ['ElevenLabs'], audioSec: Math.ceil(jarvisText(text).length / 15), lines: [{ label: 'Voorlezen', low: usd, high: usd }] };
  }

  /** Reads one answer aloud. The sound goes straight to your browser and is not kept. */
  async say(text: string, language: 'nl' | 'en'): Promise<{ audio: string }> {
    const spoken = jarvisText(text);
    if (!spoken) throw new ConnectorError('Er is geen tekst om voor te lezen.', 400);
    if (!this.eleven || !this.isOn('elevenlabs') || !this.settings().voice.voiceId) throw new ConnectorError('De Jarvis-stem heeft ElevenLabs nodig. Zet die aan en kies een stem onder Settings.', 409);
    try {
      return { audio: (await this.eleven.synthesize(spoken, language, JARVIS)).toString('base64') };
    } catch (err) {
      if (err instanceof BudgetError) throw err;
      throw new ConnectorError((err as Error).message, 502);
    }
  }

  /** A small real try. What it makes goes to the Asset Library as a concept, so you can hear or see it. */
  async tryOut(id: ConnectorId): Promise<{ text: string; assetId?: string }> {
    const c = await this.one(id);
    if (!c.canTry) throw new ConnectorError(c.status === 'connected' ? 'Hier valt niets te proberen.' : c.detail, 409);
    if (id === 'model') {
      const r = await this.deps.model.generate({ tier: 'fast', maxTokens: 400, prompt: 'Write one funny, true sentence about the Middle Ages in simple English. Only the sentence.' });
      return { text: r.text.trim().slice(0, 300) };
    }
    const day = this.deps.now().toISOString().slice(0, 10);
    const store = (data: Buffer, mime: string, ext: string, a: Pick<Asset, 'name' | 'kind' | 'maker' | 'model' | 'licence' | 'rights'>) => {
      const asset = this.deps.assets.create({ ...a, source: 'ai', licenceVerified: false, rightsNote: `Proef van ${day}.`, tags: ['proef'], date: day, status: 'concept' });
      return this.deps.assets.attach(asset.id, { sha256: this.deps.assetBlobs.put(data), name: `${asset.id}.${ext}`, mime, size: data.length }).id;
    };
    try {
      if (id === 'elevenlabs') {
        const wav = await this.eleven!.synthesize(TRY_LINE, 'en');
        return { text: 'De proefzin staat in je Asset Library.', assetId: store(wav, 'audio/wav', 'wav', { name: 'Proefzin voice-over', kind: 'audio', maker: 'ElevenLabs', model: this.settings().voice.model, licence: 'Voorwaarden van ElevenLabs', rights: 'restricted' }) };
      }
      const made = await this.openai!.generate('Background for a funny flat 2D history cartoon, vertical: an empty medieval village square at night, bold simple shapes, thick dark outlines, warm yellow light. No people, no text, no logos, no watermark. Original design.', 'low');
      return { text: 'Het proefbeeld staat in je Asset Library.', assetId: store(made.data, made.mime, 'jpg', { name: 'Proefachtergrond', kind: 'image', maker: 'OpenAI', model: made.model, licence: 'AI-output, voorwaarden van OpenAI', rights: 'commercial' }) };
    } catch (err) {
      if (err instanceof BudgetError) throw err;
      throw new ConnectorError((err as Error).message, 502);
    }
  }

  // ---- switch, limit and test ----
  /** Switching on a paid service first tests it, so "aan" always means that it works. */
  async update(id: ConnectorId, patch: { enabled?: boolean; dailyLimitUsd?: number }): Promise<Connector> {
    if (patch.dailyLimitUsd !== undefined) {
      if (!isPaid(id)) throw new ConnectorError('Deze dienst heeft geen eigen kostenlimiet.');
      this.put((s) => ({ limits: { ...s.limits, [id]: patch.dailyLimitUsd } }));
    }
    if (patch.enabled !== undefined) {
      const c = await this.one(id);
      if (!c.canSwitch) throw new ConnectorError(c.status === 'not_configured' ? c.detail : 'Deze dienst kan niet aan of uit.', 409);
      if (patch.enabled && isPaid(id)) {
        const t = await this.test(id);
        if (!t.lastTest?.ok) throw new ConnectorError(`Niet aangezet: ${t.lastTest?.detail ?? 'de test is mislukt.'}`, 409);
      }
      this.put((s) => ({ on: { ...s.on, [id]: patch.enabled } }));
    }
    return this.one(id);
  }

  private async one(id: ConnectorId): Promise<Connector> {
    return (await this.list()).find((c) => c.id === id)!;
  }

  /** Only calls that cost nothing: an account page, a model page or one free search. */
  async test(id: ConnectorId): Promise<Connector> {
    const { deps } = this;
    const c = await this.one(id);
    if (!c.canTest) throw new ConnectorError(c.status === 'not_configured' ? c.detail : 'Hier valt niets te testen.', 409);
    const run = async (): Promise<string> => {
      switch (id) {
        case 'elevenlabs': {
          const p = await this.eleven!.plan();
          return `Verbonden. Abonnement: ${p.tier}, nog ${Math.max(0, p.limit - p.used).toLocaleString('nl-NL')} tekens.${p.tier === 'free' ? ' Gratis abonnement: alleen voor previews.' : ''}`;
        }
        case 'openai-images':
          return this.openai!.check();
        case 'openverse':
          return this.stock.openverse!.check();
        case 'pexels':
          return this.stock.pexels!.check();
        case 'youtube-oauth': {
          const y = await deps.youtubeConnection();
          if (!y.signedIn || !y.channelTitle) throw new Error(y.detail);
          return y.detail;
        }
        default:
          if (['error', 'offline', 'setup_required'].includes(c.status)) throw new Error(c.detail);
          return c.detail;
      }
    };
    let result: NonNullable<Connector['lastTest']>;
    try {
      result = { ok: true, at: deps.now().toISOString(), detail: await run() };
    } catch (err) {
      const e = err as Error;
      // Network errors get plain words; their technical text could hold an address.
      result = { ok: false, at: deps.now().toISOString(), detail: e.name === 'TimeoutError' || e instanceof TypeError ? 'De dienst is niet bereikbaar. Controleer je internet en probeer het opnieuw.' : e.message };
    }
    this.put((s) => ({ tests: { ...s.tests, [id]: result } }));
    return this.one(id);
  }

  async voices(): Promise<ElevenLabsVoiceInfo[]> {
    if (!this.eleven) throw new ConnectorError('Zet eerst je ElevenLabs-sleutel in .env.', 409);
    return this.eleven.voices().catch((e: Error) => {
      throw new ConnectorError(e.message, 502);
    });
  }

  // ---- stock ----
  private source(id: StockItem['provider']): StockProvider {
    const p = this.stock[id];
    if (!p || !this.isOn(id)) throw new ConnectorError(this.deps.demo ? 'In Demo Mode wordt er niet op internet gezocht.' : 'Deze bron staat uit of is niet ingesteld. Zie Settings.', 409);
    return p;
  }

  async searchStock(provider: StockItem['provider'], q: string, kind: StockItem['kind']): Promise<StockItem[]> {
    const found = await this.source(provider).search(q, kind).catch((e: Error) => {
      throw new ConnectorError(e.message, 502);
    });
    return found.map(({ fileUrl: _hidden, ...item }) => item);
  }

  /** Into the Asset Library with its licence, maker, date and original address. Only after you looked at the licence. */
  async addStock(input: { provider: StockItem['provider']; id: string; kind: StockItem['kind']; licenceChecked: boolean }): Promise<Asset> {
    if (!input.licenceChecked) throw new ConnectorError('Bekijk eerst de licentie en vink dat aan.');
    const from = this.source(input.provider);
    let item: StockFile;
    let file: { data: Buffer; mime: string };
    try {
      item = await from.get(input.id, input.kind);
      file = await downloadStock(item.fileUrl, input.kind, { fetchImpl: this.deps.fetchImpl, resolve: this.deps.resolve });
    } catch (err) {
      throw new ConnectorError((err as Error).message, 502);
    }
    const day = this.deps.now().toISOString().slice(0, 10);
    const asset = this.deps.assets.create({
      name: item.title.slice(0, 160),
      kind: input.kind,
      source: 'stock',
      maker: item.creator,
      licence: item.licence,
      licenceUrl: item.licenceUrl,
      credit: item.credit,
      downloadUrl: item.sourceUrl,
      rights: 'commercial',
      licenceVerified: true,
      rightsNote: `Via ${input.provider === 'pexels' ? 'Pexels' : 'Openverse'}, licentie door jou bekeken op ${day}.`,
      tags: ['stock', input.provider],
      date: day,
      status: 'ready',
    });
    const ext = file.mime.split('/')[1].replace('jpeg', 'jpg').replace('mpeg', 'mp3');
    return this.deps.assets.attach(asset.id, { sha256: this.deps.assetBlobs.put(file.data), name: `${asset.id}.${ext}`, mime: file.mime, size: file.data.length });
  }
}

export const connectorIdSchema = z.enum(CONNECTOR_IDS);
