import { execFile } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { SpeechReader } from '@sbos/providers';
import { HEAR_RATE, type Heard } from '@sbos/types';

const NAME = '(?:jarvis|jervis|jarves|jarfis|charvis|djarvis|garvis|yarvis|javis)';
const HEY = new RegExp(`^\\W*(?:(?:h[eéèêiy]+j?|hai|hoi|ey|okay|ok)\\W+)?${NAME}\\b\\W*(.*)$`, 'is');
const UP = new RegExp(`\\b(?:w[aeo]+[ckg]+e?\\W*(?:me\\W*)?(?:up|op)|wk|wakeup)\\b.*\\b${NAME}\\b`, 'is');

/** Which wake words are in these texts, the first being the one to keep. */
export function wakeIn(texts: string[]): Heard {
  if (texts.some((t) => UP.test(t))) return { wake: 'wakeup' };
  for (const t of texts) {
    const m = HEY.exec(t);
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

  async hear(wav: Buffer, question: boolean): Promise<Heard> {
    if (wav.length < 44 || wav.toString('latin1', 0, 4) !== 'RIFF') throw Object.assign(new Error('Dit is geen opname.'), { status: 400 });
    // At most two at a time: a room full of talk must not slow down your Mac.
    if (this.paused() || this.busy >= 2) return {};
    this.busy++;
    try {
      const short = wav.length < HEAR_RATE * 2 * 3;
      const texts = await this.reader.hear(wav, short && !question ? ['nl_NL', 'en_US'] : ['nl_NL']);
      const heard = wakeIn(texts);
      if (question && heard.wake !== 'wakeup') return { ...heard, text: heard.text ?? (heard.wake ? undefined : texts[0]?.trim() || undefined) };
      return heard;
    } finally {
      this.busy--;
    }
  }
}

/** Brings the dashboard's own app to the front, and nothing else: the one that is open, or the first that shows this dashboard. */
export async function openDashboard(dir = join(homedir(), 'Applications')): Promise<{ opened: boolean }> {
  if (!existsSync(dir)) return { opened: false };
  const out = (cmd: string, args: string[]) => new Promise<string>((ok) => execFile(cmd, args, { timeout: 5_000 }, (e, s) => ok(e ? '' : s.trim())));
  const apps: { path: string; running: boolean }[] = [];
  for (const name of readdirSync(dir).filter((n) => n.endsWith('.app'))) {
    const path = join(dir, name);
    const plist = join(path, 'Contents/Info.plist');
    const read = (key: string) => out('/usr/bin/plutil', ['-extract', key, 'raw', '-o', '-', plist]);
    if (!/^http:\/\/(127\.0\.0\.1|localhost):4173\//.test(await read('WKManifestURL'))) continue;
    apps.push({ path, running: !!(await out('/usr/bin/lsappinfo', ['find', `bundleid=${await read('CFBundleIdentifier')}`])) });
  }
  const app = apps.find((a) => a.running) ?? apps[0];
  if (!app) return { opened: false };
  await out('/usr/bin/open', [app.path]);
  return { opened: true };
}
