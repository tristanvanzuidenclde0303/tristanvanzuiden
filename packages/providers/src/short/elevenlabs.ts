import { VOICE_MODELS, sayAs, type SfLanguage, type VoiceSettings, type VoiceStyle } from '@sbos/types';
import { writeWav } from './audio';
import type { VoiceProvider } from './voice';

const API = 'https://api.elevenlabs.io';
const RATE = 24_000;

/** How each narration style is asked for. Lower stability = more expression. */
const STYLE: Record<VoiceStyle, { stability: number; similarity_boost: number; style: number }> = {
  energetic: { stability: 0.3, similarity_boost: 0.75, style: 0.6 },
  dry: { stability: 0.6, similarity_boost: 0.8, style: 0.15 },
  calm: { stability: 0.75, similarity_boost: 0.8, style: 0 },
};

export interface ElevenLabsOptions {
  apiKey: string;
  settings: () => VoiceSettings;
  /** Called before a paid call with its price; throws when a limit would be passed. What it returns is called when the call is over. */
  before?: (usd: number) => void | Promise<() => void>;
  /** Called after a paid call that succeeded. */
  booked?: (model: string, usd: number) => void;
  fetchImpl?: typeof fetch;
}

export interface ElevenLabsVoiceInfo {
  id: string;
  name: string;
  detail: string;
}

export const voiceUsd = (chars: number, model: string): number => (chars / 1000) * (VOICE_MODELS.find((m) => m.id === model)?.usdPer1k ?? 0.08);

/**
 * ElevenLabs text to speech (official API). The key goes only in the xi-api-key header and is never logged.
 * On the free plan their terms allow only non-commercial use, so that voice counts as a preview voice.
 */
export class ElevenLabsVoice implements VoiceProvider {
  readonly id = 'elevenlabs';
  readonly label = 'ElevenLabs';
  readonly paid = true;
  /** Until the plan is known the voice counts as "not for publishing". */
  testOnly = true;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: ElevenLabsOptions) {
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  get pauseSec() {
    return this.opts.settings().pauseSec;
  }

  private async call(path: string, body?: unknown): Promise<Response> {
    const res = await this.fetchImpl(`${API}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'xi-api-key': this.opts.apiKey, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(60_000),
    });
    if (res.ok) return res;
    if (res.status === 401) throw new Error('ElevenLabs weigert de sleutel, of het tegoed is op. Controleer ELEVENLABS_API_KEY in .env en je account.');
    if (res.status === 429) throw new Error('ElevenLabs heeft het nu te druk of je limiet is bereikt. Probeer het later opnieuw.');
    throw new Error(`ElevenLabs antwoordde met HTTP ${res.status}.`);
  }

  /** Free call: the plan and how many characters are left. */
  async plan(): Promise<{ tier: string; used: number; limit: number }> {
    const s = (await (await this.call('/v1/user/subscription')).json()) as { tier?: string; character_count?: number; character_limit?: number };
    const tier = s.tier ?? 'free';
    this.testOnly = tier === 'free';
    return { tier, used: s.character_count ?? 0, limit: s.character_limit ?? 0 };
  }

  /** Free call: the voices in your own account. */
  async voices(): Promise<ElevenLabsVoiceInfo[]> {
    const v = (await (await this.call('/v2/voices?page_size=100')).json()) as { voices?: { voice_id: string; name: string; labels?: Record<string, string> }[] };
    return (v.voices ?? []).map((x) => ({ id: x.voice_id, name: x.name, detail: Object.values(x.labels ?? {}).filter(Boolean).slice(0, 4).join(', ') }));
  }

  async voiceFor(): Promise<string | undefined> {
    const s = this.opts.settings();
    if (!s.voiceId) return undefined;
    await this.plan();
    return s.voiceName ?? 'eigen stem';
  }

  /** own: other settings for this one text, such as the voice that reads answers aloud. */
  async synthesize(text: string, language: SfLanguage, own?: Partial<VoiceSettings>): Promise<Buffer> {
    const s = { ...this.opts.settings(), ...own };
    const res = await this.speak(sayAs(text, s.say), language, s, '');
    return wavOf(Buffer.from(await res.arrayBuffer()));
  }

  /** One paid request for all lines, cut in the silence between them with the times ElevenLabs sends along. */
  async tell(lines: string[], language: SfLanguage): Promise<Buffer[]> {
    const s = this.opts.settings();
    const said = lines.map((l) => sayAs(l.trim(), s.say));
    const text = said.join(' ');
    const res = await this.speak(text, language, s, '/with-timestamps');
    const { audio_base64, alignment: a } = (await res.json()) as { audio_base64?: string; alignment?: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } | null };
    // The times belong to letters: they only help when they are the letters we sent.
    if (!audio_base64 || a?.characters.join('') !== text || a.characters.length !== text.length) throw new Error('ElevenLabs gaf geen bruikbare tijden bij de stem terug.');
    const pcm = Buffer.from(audio_base64, 'base64');
    let at = 0;
    const cuts = said.slice(0, -1).map((l) => {
      at += l.length + 1;
      return Math.round(((a.character_end_times_seconds[at - 2] + a.character_start_times_seconds[at]) / 2) * RATE) * 2;
    });
    return said.map((_, i) => wavOf(pcm.subarray(i ? cuts[i - 1] : 0, cuts[i] ?? pcm.length)));
  }

  private async speak(spoken: string, language: SfLanguage, s: VoiceSettings, how: '' | '/with-timestamps'): Promise<Response> {
    if (!s.voiceId) throw new Error('Kies eerst een ElevenLabs-stem in Settings.');
    const usd = voiceUsd(spoken.length, s.model);
    const release = await this.opts.before?.(usd);
    try {
      const res = await this.call(`/v1/text-to-speech/${encodeURIComponent(s.voiceId)}${how}?output_format=pcm_${RATE}`, {
        text: spoken,
        model_id: s.model,
        // The older multilingual model works out the language itself.
        ...(s.model === 'eleven_multilingual_v2' ? {} : { language_code: language }),
        voice_settings: { ...STYLE[s.style], speed: s.speed },
      });
      // Paid as soon as they answered, also when the sound turns out to be unusable.
      this.opts.booked?.(s.model, usd);
      return res;
    } finally {
      release?.();
    }
  }
}

function wavOf(pcm: Buffer): Buffer {
  if (pcm.length < RATE / 5) throw new Error('ElevenLabs gaf geen bruikbaar geluid terug.');
  const samples = new Float32Array(Math.floor(pcm.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = pcm.readInt16LE(i * 2) / 32768;
  return writeWav(samples, RATE);
}
