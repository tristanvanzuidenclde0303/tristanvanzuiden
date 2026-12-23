/** hey = "Hey Jarvis" for the Screen Copilot; wakeup = "Wake up Jarvis", which only counts after two claps. */
export interface Heard {
  wake?: 'hey' | 'wakeup';
  /** What came after "Hey Jarvis", or the whole sentence when the app had asked for your question. */
  text?: string;
}
/** Sample rate of the recordings the dashboard sends. */
export const HEAR_RATE = 16_000;
