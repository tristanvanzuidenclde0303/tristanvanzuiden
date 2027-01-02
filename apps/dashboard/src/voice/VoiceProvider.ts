export interface ListenHandlers {
  onPartial(text: string): void;
  /** confidence: 0–1 from the recognition, when the browser gives one. */
  onFinal(text: string, info?: { confidence?: number }): void;
  onError(message: string): void;
}

/** Result of preparing the microphone before the first recording. */
export type MicReady = 'ready' | 'granted_now';

/**
 * Swappable speech layer. Push-to-talk only: listening starts on an explicit
 * user action and stops on release or the stop button. The wake
 * words are separate (see ../wake), and no provider stores audio.
 */
export interface VoiceProvider {
  readonly id: 'mock' | 'browser';
  readonly label: string;
  /** Shown in Settings and next to the mic so the user knows where audio goes. */
  readonly privacyNote: string;
  readonly demo: boolean;
  isSupported(): boolean;
  /**
   * Checks (and if needed asks for) microphone permission. 'granted_now' means the browser just showed its
   * permission prompt: the press that caused it does not record. Throws an Error with a clear message when denied.
   */
  prepare?(): Promise<MicReady>;
  startListening(handlers: ListenHandlers): void;
  stopListening(): void;
  speak(text: string, onEnd: () => void): void;
  stopSpeaking(): void;
}
