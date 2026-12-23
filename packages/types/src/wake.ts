/** hey = "Hey Jarvis" for the Screen Copilot; wakeup = "Wake up Jarvis", which only counts after two claps. */
export interface Heard {
  wake?: 'hey' | 'wakeup';
  /** What came after "Hey Jarvis", or the whole sentence when the app had asked for your question. */
  text?: string;
}
/** Sample rate of the recordings the dashboard sends. */
export const HEAR_RATE = 16_000;

/** Listening while the dashboard is closed, by the small app in the menu bar. */
export interface WakeBackground {
  possible: boolean;
  state: 'off' | 'starting' | 'listening' | 'paused' | 'denied';
  sensitivity: import('./ears').Sensitivity;
  /** Two claps are enough, without the words. */
  clapsOnly: boolean;
  /** Shows the dashboard app full screen when it opens; allowed: macOS lets Jarvis do that. */
  fullscreen: boolean;
  allowed: boolean;
  /** What it noticed last, so you can try it out. */
  last?: string;
  error?: string;
}
/** Something said to that app. id is the time; a copilot event without text means: the question is still coming. */
export interface WakeEvent {
  id: number;
  /** claps: two claps and no words; opens the dashboard, but leaves one that is already open as it is. */
  target: 'dashboard' | 'copilot' | 'claps';
  text?: string;
}
