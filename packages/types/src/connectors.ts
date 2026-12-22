import type { AgentId } from './company';

/** Connector Setup Center: every service the Shorts workflow can use, in one list with one way to test and switch. */
export const CONNECTOR_IDS = ['model', 'ffmpeg', 'cartoon', 'mac-voice', 'elevenlabs', 'openai-images', 'openverse', 'pexels', 'own-sounds', 'youtube-public', 'youtube-oauth', 'ai-video'] as const;
export type ConnectorId = (typeof CONNECTOR_IDS)[number];

export const CONNECTOR_STATUS_LABELS = {
  not_configured: 'Niet ingesteld',
  setup_required: 'Setup vereist',
  testing: 'Verbinding testen',
  connected: 'Verbonden',
  read_only: 'Alleen read-only',
  offline: 'Tijdelijk offline',
  error: 'Fout',
  cost_blocked: 'Geblokkeerd door kostenlimiet',
} as const;
export type ConnectorStatus = keyof typeof CONNECTOR_STATUS_LABELS;

export interface Connector {
  id: ConnectorId;
  name: string;
  /** What it does, in one line. */
  role: string;
  status: ConnectorStatus;
  detail: string;
  paid: 'free' | 'paid' | 'free_key';
  cost: string;
  limits: string;
  agents: AgentId[];
  skills: string[];
  /** Names of the settings in .env that are still empty. Never their values. */
  missing: string[];
  /** Used by the app right now (switched on, or always on). */
  enabled: boolean;
  /** You can switch it on and off here. */
  canSwitch: boolean;
  canTest: boolean;
  /** Dollars a day for this service alone, on top of your total budget. */
  dailyLimitUsd?: number;
  spentTodayUsd?: number;
  lastTest?: { ok: boolean; at: string; detail: string };
  /** Version of the service or model the app talks to. */
  version: string;
  /** How the price is built up. */
  priceModel: string;
  /** What one use costs, least and most, in US dollars; empty when that is not known. */
  usdPerUse?: { low: number; high: number; per: string };
  /** Rights a sign-in asks for, in plain words. Empty when there is no sign-in. */
  scopes: string[];
  /** Names of the settings in .env and whether they are filled in. Never their values. */
  settings: { name: string; filled: boolean }[];
  /** What happens without this service. */
  fallback: string;
  /** Who sends the bill and where you arrange it yourself. */
  billing?: { provider: string; url: string; note: string };
  /** A small real try that shows it works; may cost a little. */
  canTry: boolean;
  /** What you do yourself, step by step. */
  steps: string[];
  link?: string;
}

export const VOICE_MODELS = [
  { id: 'eleven_multilingual_v2', label: 'Multilingual v2', usdPer1k: 0.08 },
  { id: 'eleven_v4', label: 'v4', usdPer1k: 0.08 },
  { id: 'eleven_flash_v2_5', label: 'Flash v2.5 (goedkoper)', usdPer1k: 0.04 },
] as const;
export type VoiceModelId = (typeof VOICE_MODELS)[number]['id'];

export const VOICE_STYLES = ['energetic', 'dry', 'calm'] as const;
export type VoiceStyle = (typeof VOICE_STYLES)[number];
export const VOICE_STYLE_LABELS: Record<VoiceStyle, string> = { energetic: 'Energiek', dry: 'Droogkomisch', calm: 'Rustig' };

export interface VoiceSettings {
  model: VoiceModelId;
  voiceId?: string;
  voiceName?: string;
  style: VoiceStyle;
  /** 1 = normal. */
  speed: number;
  /** Breath after every line, seconds. */
  pauseSec: number;
  /** How to say a word; subtitles keep the normal spelling. */
  say: { word: string; as: string }[];
}
export const VOICE_SETTINGS_DEFAULT: VoiceSettings = { model: 'eleven_multilingual_v2', style: 'energetic', speed: 1.05, pauseSec: 0.25, say: [] };

/** The calm British butler that reads answers aloud: your own ElevenLabs voice, quiet and quick. Not a copy of an actor. */
export const JARVIS: Partial<VoiceSettings> & { model: VoiceModelId } = { model: 'eleven_flash_v2_5', style: 'calm', speed: 1, say: [] };
export const JARVIS_MAX_CHARS = 600;

/** What is really spoken: no links, code or markdown signs, and whole sentences up to the maximum. */
export function jarvisText(text: string): string {
  const clean = text.replace(/```[\s\S]*?```/g, ' ').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, ' ').replace(/[*_#`>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (clean.length <= JARVIS_MAX_CHARS) return clean;
  const part = clean.slice(0, JARVIS_MAX_CHARS);
  const end = Math.max(part.lastIndexOf('. '), part.lastIndexOf('! '), part.lastIndexOf('? '));
  return end > 200 ? part.slice(0, end + 1) : part.slice(0, part.lastIndexOf(' ') > 0 ? part.lastIndexOf(' ') : undefined);
}

/** The spoken text: your pronunciation rules applied to whole words. */
export function sayAs(text: string, rules: VoiceSettings['say']): string {
  return rules.reduce((t, r) => (r.word.trim() ? t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${r.word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'), () => r.as) : t), text);
}

export const IMAGE_QUALITIES = ['low', 'medium', 'high'] as const;
export type ImageQuality = (typeof IMAGE_QUALITIES)[number];

export interface ConnectorSettings {
  voice: VoiceSettings;
  images: { quality: ImageQuality };
  /** To show dollar prices in euros. */
  eurPerUsd: number;
}

/** A free picture or sound found by a stock service. Nothing is saved until you choose it. */
export interface StockItem {
  id: string;
  provider: 'openverse' | 'pexels';
  kind: 'image' | 'audio';
  title: string;
  creator?: string;
  licence: string;
  licenceUrl: string;
  sourceUrl: string;
  /** Text that has to go with it; empty when naming the maker is not required. */
  credit?: string;
  seconds?: number;
}

/** Shown with every paid service. The app never buys, tops up or changes anything at a provider. */
export const BILLING_ANTHROPIC = 'Anthropic API-gebruik wordt beheerd via Anthropic Console → Billing. Claude Pro en Anthropic API-billing zijn niet automatisch hetzelfde. Second Brain OS mag nooit zelfstandig credits kopen.';
export const BILLING_OTHER = 'Deze connector wordt rechtstreeks door de externe provider gefactureerd. Je moet zelf een account, plan en betaalmethode instellen.';

/** A step that has no service: what it is for, what it can cost, what you do, and the cheap way without it. */
export interface MissingConnector {
  id: ConnectorId;
  name: string;
  role: string;
  cost: string;
  steps: string[];
  fallback: string;
}
export const missingConnectors = (list: Connector[]): MissingConnector[] => list.filter((c) => c.status === 'not_configured' || c.status === 'setup_required' || c.status === 'error').map(({ id, name, role, cost, steps, fallback }) => ({ id, name, role, cost, steps, fallback }));

/** Whether your keys can end up on GitHub. */
export interface SecretCheck {
  ok: boolean;
  points: { label: string; ok: boolean }[];
}
