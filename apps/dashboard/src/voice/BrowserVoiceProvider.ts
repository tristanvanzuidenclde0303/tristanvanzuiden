import type { ListenHandlers, MicReady, VoiceProvider } from './VoiceProvider';

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string; confidence?: number } }>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

const IS_MAC = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform || navigator.userAgent);

export const MIC_DENIED =
  'Chrome mag je microfoon niet gebruiken. Klik links in de adresbalk op het icoon naast het adres → Microfoon → Toestaan, en laad de pagina opnieuw.' +
  (IS_MAC ? ' Werkt het daarna nog niet? Open Systeeminstellingen → Privacy en beveiliging → Microfoon en zet Google Chrome aan (Chrome daarna opnieuw starten).' : '');
const MIC_MISSING = `Geen microfoon gevonden. Sluit er een aan${IS_MAC ? ' of kies er een in Systeeminstellingen → Geluid → Invoer' : ''}.`;
const MIC_BUSY = `De microfoon is niet bereikbaar: hij is in gebruik door een andere app${IS_MAC ? ', of macOS blokkeert hem (Systeeminstellingen → Privacy en beveiliging → Microfoon)' : ''}.`;

const ERRORS: Record<string, string> = {
  'not-allowed': MIC_DENIED,
  'service-not-allowed': 'Spraakherkenning is geblokkeerd in deze browser. In Chrome: controleer of de site toegang tot de microfoon heeft.',
  'no-speech': 'Geen spraak gehoord. Houd de knop ingedrukt terwijl je praat.',
  'audio-capture': MIC_MISSING,
  network: 'Spraakherkenning heeft een internetverbinding nodig (Chrome stuurt de opname naar de spraakdienst van Google).',
  'language-not-supported': 'Deze taal wordt niet ondersteund door de spraakherkenning van je browser.',
  aborted: 'Opname gestopt.',
};

/** Chrome reads at most ~15 seconds per utterance: speak in sentences. */
export function speechChunks(text: string, max = 180): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().match(/[^.!?;:]+[.!?;:]*\s*/g) ?? [];
  const chunks: string[] = [];
  let cur = '';
  for (const s of sentences) {
    if ((cur + s).length > max && cur) {
      chunks.push(cur.trim());
      cur = '';
    }
    if (s.length > max) {
      for (let i = 0; i < s.length; i += max) chunks.push(s.slice(i, i + max).trim());
    } else cur += s;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks.filter(Boolean);
}

/**
 * Web Speech API: speech-to-text plus speechSynthesis for text-to-speech. The browser never hands audio to the
 * page, so this app cannot store it. Chrome may end recognition on its own during a pause; while you still hold
 * the button it is restarted, so a press is one recording.
 */
export class BrowserVoiceProvider implements VoiceProvider {
  readonly id = 'browser';
  readonly label = 'Browser-spraak (Web Speech API)';
  readonly privacyNote =
    'Alleen tijdens het ingedrukt houden. Je browser verwerkt de opname: in Chrome gaat de audio naar de spraakdienst van Google, Safari gebruikt Apple. Deze app krijgt alleen de tekst en slaat nooit audio op.';
  readonly demo = false;
  private recognition: Recognition | undefined;
  private finalText = '';
  private lastPartial = '';
  private confidences: number[] = [];
  private handlers: ListenHandlers | undefined;
  private holding = false;
  private restarts = 0;
  private speakToken = 0;

  constructor(private readonly lang = 'nl-NL') {}

  isSupported() {
    return typeof window !== 'undefined' && !!recognitionCtor() && 'speechSynthesis' in window;
  }

  async prepare(): Promise<MicReady> {
    if (typeof window !== 'undefined' && window.isSecureContext === false) throw new Error('De microfoon werkt alleen via https of localhost. Open het dashboard via http://localhost:5173.');
    let state: PermissionState | undefined;
    try {
      state = (await navigator.permissions?.query({ name: 'microphone' as PermissionName }))?.state;
    } catch {
      state = undefined; // Safari and older browsers: just try
    }
    if (state === 'granted') return 'ready';
    if (state === 'denied') throw new Error(MIC_DENIED);
    if (!navigator.mediaDevices?.getUserMedia) return 'ready';
    // Ask once. The stream is closed at once: nothing is recorded, and this press does not start listening.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
      return state === 'prompt' ? 'granted_now' : 'ready';
    } catch (err) {
      const name = (err as { name?: string }).name;
      if (name === 'NotAllowedError' || name === 'SecurityError') throw new Error(MIC_DENIED);
      if (name === 'NotFoundError' || name === 'OverconstrainedError') throw new Error(MIC_MISSING);
      if (name === 'NotReadableError' || name === 'AbortError') throw new Error(MIC_BUSY);
      throw new Error(`De microfoon kon niet worden geopend: ${(err as Error).message ?? name}`);
    }
  }

  startListening(handlers: ListenHandlers) {
    if (!recognitionCtor()) {
      handlers.onError('Deze browser ondersteunt geen spraakherkenning. Gebruik Chrome, Edge of Safari.');
      return;
    }
    this.handlers = handlers;
    this.finalText = '';
    this.lastPartial = '';
    this.confidences = [];
    this.holding = true;
    this.restarts = 0;
    this.spawn();
  }

  private spawn() {
    const Ctor = recognitionCtor()!;
    const r = new Ctor();
    r.lang = this.lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    const base = this.finalText;
    let own = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) {
          own += res[0].transcript;
          // Chrome reports 0 when it has no score: leave those out.
          if (res[0].confidence) this.confidences.push(res[0].confidence);
        } else interim += res[0].transcript;
      }
      this.finalText = join(base, own);
      this.lastPartial = join(this.finalText, interim);
      this.handlers?.onPartial(this.lastPartial);
    };
    r.onerror = (e) => {
      // A pause while you still hold the button is not an error: onend restarts.
      if (e.error === 'no-speech' && this.holding) return;
      if (e.error === 'aborted') return;
      const h = this.handlers;
      this.holding = false;
      this.handlers = undefined;
      h?.onError(ERRORS[e.error] ?? `Spraakfout: ${e.error}`);
    };
    r.onend = () => {
      if (this.recognition === r) this.recognition = undefined;
      if (this.holding && this.handlers && this.restarts < 20) {
        this.restarts++;
        this.spawn();
        return;
      }
      this.finish();
    };
    this.recognition = r;
    try {
      r.start();
    } catch {
      this.finish();
    }
  }

  private finish() {
    const h = this.handlers;
    if (!h) return;
    this.handlers = undefined;
    this.holding = false;
    const text = (this.finalText || this.lastPartial).trim();
    const confidence = this.confidences.length ? this.confidences.reduce((a, b) => a + b, 0) / this.confidences.length : undefined;
    if (text) h.onFinal(text, { confidence });
    else h.onError(ERRORS['no-speech']);
  }

  stopListening() {
    this.holding = false;
    if (this.recognition) this.recognition.stop();
    else this.finish();
  }

  speak(text: string, onEnd: () => void) {
    const synth = window.speechSynthesis;
    const token = ++this.speakToken;
    synth.cancel();
    const chunks = speechChunks(text.slice(0, 4000));
    const voice = pickVoice(synth.getVoices(), this.lang);
    let i = 0;
    const next = () => {
      if (token !== this.speakToken) return;
      if (i >= chunks.length) return onEnd();
      const u = new SpeechSynthesisUtterance(chunks[i++]);
      u.lang = this.lang;
      if (voice) u.voice = voice;
      u.onend = next;
      u.onerror = (e) => (e.error === 'interrupted' || e.error === 'canceled' ? undefined : next());
      synth.speak(u);
    };
    if (!chunks.length) return onEnd();
    // Chrome drops a speak() that comes right after cancel(): start on the next tick.
    setTimeout(next, 60);
  }

  stopSpeaking() {
    this.speakToken++;
    window.speechSynthesis?.cancel();
  }
}

function join(a: string, b: string): string {
  return [a.trim(), b.trim()].filter(Boolean).join(' ');
}

/** A voice for the language; on macOS Chrome prefers the local (non-network) voice. */
export function pickVoice(voices: SpeechSynthesisVoice[], lang: string): SpeechSynthesisVoice | undefined {
  const base = lang.slice(0, 2).toLowerCase();
  const matching = voices.filter((v) => v.lang.replace('_', '-').toLowerCase().startsWith(base));
  return matching.find((v) => v.lang.replace('_', '-') === lang && v.localService) ?? matching.find((v) => v.lang.replace('_', '-') === lang) ?? matching[0];
}
