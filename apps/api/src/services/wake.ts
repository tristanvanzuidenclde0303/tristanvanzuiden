import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { SpeechReader } from '@sbos/providers';
import { HEAR_RATE, type Heard } from '@sbos/types';

const NAME = '(?:jarvis|jervis|jarves|jarfis|charvis|djarvis|garvis|yarvis|javis)';
const HEY = new RegExp(`^\\W*(?:(?:h[eéèêiy]+j?|hai|hoi|ey|okay|ok)\\W+)?${NAME}\\b\\W*(.*)$`, 'is');
/** "Hey Jarvis" in the middle of other talk; a bare "Jarvis" there is just somebody mentioning him. */
const HEY_INSIDE = new RegExp(`\\b(?:hey|h[eé]|hee|hij|hai|hoi)[\\s,]+${NAME}\\b\\W*(.*)$`, 'is');
const UP = new RegExp(`\\b(?:w[aeo]+[ckg]+e?\\W*(?:me\\W*)?(?:up|op)|wk|wakeup)\\b.*\\b${NAME}\\b`, 'is');

/** After two claps half of "Wake up Jarvis" is clear enough, also between other voices. */
const AFTER_CLAPS = new RegExp(`\\b${NAME}\\b|\\bwake\\W*up\\b`, 'i');

/** Which wake words are in these texts, the first being the one to keep. */
export function wakeIn(texts: string[]): Heard {
  if (texts.some((t) => UP.test(t))) return { wake: 'wakeup' };
  for (const t of texts) {
    const m = HEY.exec(t) ?? HEY_INSIDE.exec(t);
    if (m) return { wake: 'hey', text: m[1].trim() || undefined };
  }
  return {};
}

/**
 * Listens for the wake words in short recordings from the dashboard. Everything happens on this Mac; a sentence
 * without a wake word is forgotten at once and is not sent back, stored or logged.
 */
export class WakeService {
  private busy = 0;
  constructor(
    private readonly reader: SpeechReader,
    private readonly paused: () => boolean,
    /** Absent in tests: those must never open an app on your Mac. */
    private readonly show?: () => Promise<{ opened: boolean }>,
  ) {}

  open(): Promise<{ opened: boolean }> {
    return this.show?.() ?? Promise.resolve({ opened: false });
  }

  /** "Hello boss", played by the Mac itself: the app may not make sound until you have clicked in it. */
  async greet(): Promise<{ played: boolean }> {
    if (!this.show || this.paused()) return { played: false };
    execFile('/usr/bin/afplay', [join(import.meta.dirname, '../../../dashboard/src/intro/greeting.mp3')], { timeout: 15_000 }, () => undefined);
    return { played: true };
  }

  available(): boolean {
    return this.reader.available();
  }

  async prepare(): Promise<{ ready: true }> {
    if (!this.reader.available()) throw Object.assign(new Error('Dit werkt alleen als Second Brain OS op een Mac draait.'), { status: 409 });
    await this.reader.prepare().catch((e: Error) => {
      throw Object.assign(e, { status: 409 });
    });
    return { ready: true };
  }

  async hear(wav: Buffer, question: boolean, clapped = false): Promise<Heard> {
    if (wav.length < 44 || wav.toString('latin1', 0, 4) !== 'RIFF') throw Object.assign(new Error('Dit is geen opname.'), { status: 400 });
    // At most two at a time: a room full of talk must not slow down your Mac.
    if (this.paused() || this.busy >= 2) return {};
    this.busy++;
    try {
      // English hears the wake words through Dutch talk; Dutch keeps your question right.
      const short = wav.length < HEAR_RATE * 2 * 6;
      const texts = await this.reader.hear(wav, (short && !question) || clapped ? ['nl_NL', 'en_US'] : ['nl_NL']);
      const heard = wakeIn(texts);
      if (clapped && !heard.text && texts.some((t) => AFTER_CLAPS.test(t))) return { wake: 'wakeup' };
      if (question && heard.wake !== 'wakeup') return { ...heard, text: heard.text ?? (heard.wake ? undefined : texts[0]?.trim() || undefined) };
      return heard;
    } finally {
      this.busy--;
    }
  }
}

/** The Dock apps that show this dashboard. */
async function dashboardApps(dir: string): Promise<{ path: string; id: string }[]> {
  if (!existsSync(dir)) return [];
  const apps: { path: string; id: string }[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.app'))) {
    const path = join(dir, name);
    const read = (key: string) => out('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', join(path, 'Contents/Info.plist')]);
    if (/^http:\/\/(127\.0\.0\.1|localhost):4173\//.test(await read('WKManifestURL'))) apps.push({ path, id: await read('CFBundleIdentifier') });
  }
  return apps;
}
const out = (cmd: string, args: string[]) => new Promise<string>((ok) => execFile(cmd, args, { timeout: 5_000 }, (e, s) => ok(e ? '' : s.trim())));
export const dashboardIds = async (dir = join(homedir(), 'Applications')): Promise<string[]> => (await dashboardApps(dir)).map((a) => a.id);

/** Brings the dashboard's own app to the front, and nothing else: the one that is open, or the first that shows this dashboard. */
export async function openDashboard(dir = join(homedir(), 'Applications')): Promise<{ opened: boolean }> {
  const apps = await dashboardApps(dir);
  let app = apps[0];
  for (const a of apps) if (await out('/usr/bin/lsappinfo', ['find', `bundleid=${a.id}`])) app = a;
  if (!app) return { opened: false };
  await out('/usr/bin/open', [app.path]);
  return { opened: true };
}
