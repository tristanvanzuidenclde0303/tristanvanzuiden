/** Linked folders and read-only calendars: your own data, read locally or from private links. */

/**
 * Linked folders: files in folders you chose (Documents, Desktop, Google Drive…)
 * are read locally into the library and kept up to date. Read-only on your disk:
 * this never writes, moves or deletes a file in the folder. Removing a link only
 * removes the copies in the app.
 */
export interface FolderLink {
  id: string;
  path: string;
  label: string;
  addedAt: string;
  lastSync?: string;
  /** Files in the library from this folder after the last sync. */
  files?: number;
  /** What the last sync did. */
  added?: number;
  updated?: number;
  removed?: number;
  skipped?: number;
  /** Why files were skipped, in plain words (e.g. only in iCloud, not downloaded). */
  skippedNote?: string;
  error?: string;
}

export interface FolderPreset {
  label: string;
  path: string;
  exists: boolean;
  linked: boolean;
  /** Why it is not available, in plain words. */
  note?: string;
}

/**
 * Read-only calendars from their private iCal (.ics) links: Google Calendar's
 * "secret address in iCal format" and iCloud's shared-calendar link.
 * Nothing is ever written to a calendar. The links are secrets: they are read
 * from .env, never logged, never returned to the browser.
 */
export interface CalendarFeedConfig {
  label: string;
  /** "google" | "icloud" | "ics" — only for showing where it comes from. */
  kind: 'google' | 'icloud' | 'ics';
  url: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location?: string;
  calendar: string;
  kind: CalendarFeedConfig['kind'];
}

export interface CalendarFeedStatus {
  label: string;
  kind: CalendarFeedConfig['kind'];
  state: 'connected' | 'error';
  detail: string;
  events: number;
  checkedAt: string;
}

export interface CalendarView {
  configured: boolean;
  feeds: CalendarFeedStatus[];
  events: CalendarEvent[];
  from: string;
  to: string;
  /** Always "user": your own calendar, not a model or demo. */
  origin: 'user' | 'demo';
}
