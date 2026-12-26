import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SfLanguage } from '@sbos/types';

/** Turns one spoken line into a WAV file (16-bit mono PCM). */
export interface VoiceProvider {
  readonly id: string;
  readonly label: string;
  /** Only for previews: the licence does not allow publishing it. */
  readonly testOnly: boolean;
  /** Every line costs money: only used when you approved the costs. */
  readonly paid?: boolean;
  /** Breath after each line, seconds. */
  readonly pauseSec?: number;
  /** The name of the voice, or undefined when this computer has none for the language. */
  voiceFor(language: SfLanguage): Promise<string | undefined>;
  synthesize(text: string, language: SfLanguage): Promise<Buffer>;
  /** The whole story in one breath, one WAV per line: the voice builds up instead of starting again at every line. */
  tell?(lines: string[], language: SfLanguage): Promise<Buffer[]>;
}

const PREFERRED: Record<SfLanguage, { names: string[]; locale: RegExp }> = {
  nl: { names: ['Xander', 'Ellen'], locale: /\snl_[A-Z]{2}\s/ },
  en: { names: ['Daniel', 'Samantha'], locale: /\sen_(GB|US)\s/ },
};

/**
 * The voices built into macOS. Free and offline, but Apple's licence allows them only for personal, non-commercial
 * use, so this is a voice to judge a preview with and never one to publish.
 */
export class MacSayVoice implements VoiceProvider {
  readonly id = 'macos-say';
  readonly label = 'Lokale teststem van je Mac';
  readonly testOnly = true;
  private names?: Promise<string>;

  constructor(private readonly opts: { command?: string; platform?: string } = {}) {}

  private get command() {
    return this.opts.command ?? '/usr/bin/say';
  }

  async voiceFor(language: SfLanguage): Promise<string | undefined> {
    if ((this.opts.platform ?? platform()) !== 'darwin') return undefined;
    this.names ??= run(this.command, ['-v', '?']).catch(() => '');
    const { names, locale } = PREFERRED[language];
    const list = (await this.names).split('\n').filter((l) => locale.test(l));
    return names.find((n) => list.some((l) => l.startsWith(`${n} `)));
  }

  async synthesize(text: string, language: SfLanguage): Promise<Buffer> {
    const voice = await this.voiceFor(language);
    if (!voice) throw new Error('Deze computer heeft geen stem voor deze taal.');
    const dir = mkdtempSync(join(tmpdir(), 'sbos-say-'));
    try {
      const input = join(dir, 'line.txt');
      const output = join(dir, 'line.wav');
      // From a file, never as an argument; [[…]] would be a command to the voice.
      writeFileSync(input, text.replace(/\[\[|\]\]/g, ' '), { mode: 0o600 });
      await run(this.command, ['-v', voice, '-r', '160', '-f', input, '--file-format=WAVE', '--data-format=LEI16@44100', '-o', output]);
      return readFileSync(output);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
    let out = '';
    child.stdout.on('data', (c: Buffer) => (out += c.toString()));
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(`De teststem stopte met code ${code}.`))));
  });
}
