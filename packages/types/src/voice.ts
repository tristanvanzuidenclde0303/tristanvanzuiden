import type { DataOrigin } from './origin';

export type VoiceState = 'idle' | 'preparing' | 'recording' | 'transcribing' | 'review' | 'thinking' | 'speaking' | 'error';

export interface VoiceTurn {
  id: string;
  transcript: string;
  response: string;
  /** Where the answer came from (memory, model, graphify, demo…). */
  responseOrigin: DataOrigin;
  at: string;
}
