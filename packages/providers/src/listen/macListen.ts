import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { platform, tmpdir } from 'node:os';
import { join } from 'node:path';

/** Turns a short recording into words, on this computer. One text per language it listened in. */
export interface SpeechReader {
  available(): boolean;
  /** Gets ready the first time, which can take a minute. */
  prepare(): Promise<void>;
  hear(wav: Buffer, languages: ('nl_NL' | 'en_US')[]): Promise<string[]>;
}

const SOURCE = `import AVFoundation
import Foundation
import Speech
@main struct Listen { static func main() async {
  var out: [String] = []
  let args = CommandLine.arguments
  for lang in args.dropFirst(2) {
    do {
      let words = DictationTranscriber(locale: Locale(identifier: lang), contentHints: [.shortForm], transcriptionOptions: [], reportingOptions: [], attributeOptions: [])
      if args[1] == "install" {
        if let get = try await AssetInventory.assetInstallationRequest(supporting: [words]) { try await get.downloadAndInstall() }
        continue
      }
      let analyzer = SpeechAnalyzer(modules: [words])
      let context = AnalysisContext()
      context.contextualStrings[.general] = ["Hey Jarvis", "Wake up Jarvis", "Jarvis"]
      try await analyzer.setContext(context)
      async let text = words.results.reduce("") { $0 + String($1.text.characters) }
      let file = try AVAudioFile(forReading: URL(fileURLWithPath: args[1]))
      if let last = try await analyzer.analyzeSequence(from: file) { try await analyzer.finalizeAndFinish(through: last) } else { await analyzer.cancelAndFinishNow() }
      out.append(try await text)
    } catch { out.append("") ; FileHandle.standardError.write(Data("\\(error)".utf8)) }
  }
  print(String(data: try! JSONEncoder().encode(out), encoding: .utf8)!)
}}
`;

const run = (cmd: string, args: string[], timeout: number) =>
  new Promise<string>((ok, fail) => execFile(cmd, args, { timeout, maxBuffer: 1024 * 1024 }, (err, stdout) => (err ? fail(err) : ok(stdout))));

/** The dictation built into macOS 26 and later. Free, offline, and it needs no extra permission because it only reads a file. */
export class MacSpeechReader implements SpeechReader {
  private ready?: Promise<void>;
  private readonly binary: string;

  /** dir: where the small listening program is kept. Without it (tests) nothing is built and nothing listens. */
  constructor(private readonly dir?: string) {
    this.binary = join(dir ?? '', `listen-${createHash('sha256').update(SOURCE).digest('hex').slice(0, 12)}`);
  }

  available(): boolean {
    return !!this.dir && platform() === 'darwin' && (existsSync(this.binary) || existsSync('/usr/bin/swiftc'));
  }

  prepare(): Promise<void> {
    this.ready ??= this.build().catch((e: Error) => {
      this.ready = undefined;
      throw new Error('De spraakherkenning van je Mac kon niet worden klaargezet. Hiervoor zijn macOS 26 of nieuwer en de Command Line Tools van Apple nodig.', { cause: e });
    });
    return this.ready;
  }

  private async build(): Promise<void> {
    if (existsSync(this.binary)) return;
    mkdirSync(this.dir!, { recursive: true, mode: 0o700 });
    const source = `${this.binary}.swift`;
    writeFileSync(source, SOURCE, { mode: 0o600 });
    await run('/usr/bin/swiftc', ['-O', '-parse-as-library', source, '-o', `${this.binary}.new`], 300_000);
    // Apple's own language files, when this Mac does not have them yet.
    await run(`${this.binary}.new`, ['install', 'nl_NL', 'en_US'], 300_000);
    renameSync(`${this.binary}.new`, this.binary);
    rmSync(source, { force: true });
  }

  async hear(wav: Buffer, languages: ('nl_NL' | 'en_US')[]): Promise<string[]> {
    await this.prepare();
    const dir = mkdtempSync(join(tmpdir(), 'sbos-hear-'));
    try {
      const file = join(dir, 'clip.wav');
      writeFileSync(file, wav, { mode: 0o600 });
      return JSON.parse(await run(this.binary, [file, ...languages], 20_000)) as string[];
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
