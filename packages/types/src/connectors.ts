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
  offline: 'Offline',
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
