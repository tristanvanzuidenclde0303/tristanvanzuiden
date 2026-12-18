import type { ListenHandlers, VoiceProvider } from './VoiceProvider';

/** No microphone, no audio. Produces a labelled demo transcript so the flow can be tested. */
export class MockVoiceProvider implements VoiceProvider {
  readonly id = 'mock';
  readonly label = 'Demo (geen microfoon)';
  readonly privacyNote = 'Er wordt geen audio opgenomen of verstuurd. Transcripties zijn voorbeeldtekst.';
  readonly demo = true;
  private handlers: ListenHandlers | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly transcript = 'idee demo: korte video over mijn ochtendroutine') {}

  isSupported() {
    return true;
  }

  startListening(handlers: ListenHandlers) {
    this.handlers = handlers;
    this.timer = setTimeout(() => handlers.onPartial(this.transcript.slice(0, 12)), 300);
  }

  stopListening() {
    if (this.timer) clearTimeout(this.timer);
    this.handlers?.onFinal(this.transcript, { confidence: 0.92 });
    this.handlers = undefined;
  }

  speak(_text: string, onEnd: () => void) {
    this.timer = setTimeout(onEnd, 400);
  }

  stopSpeaking() {
    if (this.timer) clearTimeout(this.timer);
  }
}
