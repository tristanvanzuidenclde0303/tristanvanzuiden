import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ScreenLine } from '@sbos/types';

/** Reads the text in a picture. */
export interface TextReader {
  available(): boolean;
  read(png: Buffer): Promise<ScreenLine[]>;
}

const SCRIPT = `ObjC.import('Vision');
function run(argv) {
  const h = $.VNImageRequestHandler.alloc.initWithURLOptions($.NSURL.fileURLWithPath(argv[0]), $.NSDictionary.dictionary);
  const r = $.VNRecognizeTextRequest.alloc.init;
  r.recognitionLevel = 0;
  r.usesLanguageCorrection = false;
  if (!h.performRequestsError($.NSArray.arrayWithObject(r), Ref())) throw new Error('niet gelezen');
  const out = [];
  for (let i = 0; i < r.results.count; i++) {
    const o = r.results.objectAtIndex(i), c = o.topCandidates(1).objectAtIndex(0), b = o.boundingBox;
    out.push({ text: ObjC.unwrap(c.string), confidence: c.confidence, x: b.origin.x, y: 1 - b.origin.y - b.size.height, w: b.size.width, h: b.size.height });
  }
  return JSON.stringify(out);
}`;

/** The text recognition built into macOS: free, and the picture never leaves this Mac. */
export class MacTextReader implements TextReader {
  available(): boolean {
    return platform() === 'darwin';
  }

  async read(png: Buffer): Promise<ScreenLine[]> {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-screen-'));
    try {
      const file = join(dir, 'screen.png');
      writeFileSync(file, png, { mode: 0o600 });
      // The first time after a restart macOS loads its model, which can take a minute; after that it is under a second.
      const out = await new Promise<string>((ok, fail) => execFile('/usr/bin/osascript', ['-l', 'JavaScript', '-e', SCRIPT, file], { timeout: 120_000, maxBuffer: 8 * 1024 * 1024, env: { PATH: '/usr/bin:/bin' } }, (err, stdout) => (err ? fail(new Error('macOS kon dit beeld niet lezen.')) : ok(stdout))));
      return JSON.parse(out) as ScreenLine[];
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}
