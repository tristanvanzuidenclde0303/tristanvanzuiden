import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeWav, type CartoonEngine, type CartoonInput, type GenerateRequest, type ModelProvider, type VoiceProvider } from '@sbos/providers';
import { SF_CRITERIA, SF_FPS, SF_HOOK_CRITERIA, type SfLayer, type SfRun } from '@sbos/types';
import { createApp } from '../src/app';
import { SHORT_FACTORY } from '../src/services/shortFactory';
import { withUsage } from '../src/services/usage';
import { NOW } from './helpers';

export const dir = mkdtempSync(join(tmpdir(), 'sbos-sf-'));
export type App = ReturnType<typeof createApp>;

/** 2.7 words a second, as loud as a voice. */
export const voice: VoiceProvider = {
  id: 'fake-voice',
  label: 'Teststem',
  testOnly: true,
  voiceFor: async () => 'Fake',
  synthesize: async (text) => {
    const samples = new Float32Array(Math.round((text.split(' ').length / 2.7) * 22_050));
    for (let i = 0; i < samples.length; i++) samples[i] = Math.sin(i / 20) * 0.4;
    return writeWav(samples, 22_050);
  },
};

export const engine = (over: Partial<CartoonEngine> = {}) => {
  let last: CartoonInput | undefined;
  const e: CartoonEngine = {
    available: async () => true,
    render: async (i) => {
      last = i;
      writeFileSync(i.output, 'video');
    },
    poster: async (_v, out) => writeFileSync(out, 'poster'),
    probe: async () => ({ width: 1080, height: 1920, durationSec: last?.durationSec, hasAudio: true, hasVideo: true }),
    ...over,
  };
  return e;
};

export const png = (width: number, height: number) => {
  const b = Buffer.alloc(32);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
};

/** Does what the dashboard does: pictures per scene, subtitles, then the montage. */
export async function draw(app: App, run: SfRun, width = 800): Promise<SfRun> {
  const sha256 = app.videoBlobs.put(png(width, 90));
  for (const short of run.shorts.filter((s) => s.render.state === 'needed')) {
    const s = app.shortFactory.claim(run.id, short.id, 'venster-1');
    for (const [scene, x] of s.scenes.entries()) {
      const path = join(dir, `${s.id}-${scene}.mjpeg`);
      writeFileSync(path, Buffer.concat(Array.from({ length: Math.round(x.durationSec! * SF_FPS) }, () => Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]))));
      await app.shortFactory.addFrames(run.id, s.id, { version: s.version, client: 'venster-1', scene, path });
    }
    const layers: SfLayer[] = s.captions.map((c) => ({ sha256, x: 0.5, y: 0.75, start: c.start, end: c.end, width: 1, height: 1 }));
    app.shortFactory.render(run.id, s.id, { version: s.version, client: 'venster-1', layers });
    await vi.waitFor(async () => expect((await app.shortFactory.get(run.id)).shorts.find((o) => o.id === s.id)!.render.state).toMatch(/done|failed/));
  }
  return app.shortFactory.get(run.id);
}

// ---- live, with a scripted model ----
export const words = (n: number) => Array.from({ length: n }, (_, i) => `woord${i}`).join(' ');
export const look = { text: 'TEKST', visual: 'Een ridder zwaait.', figures: [{ role: 'knight', expression: 'happy', action: 'wave', side: 'center', prop: 'none' }], camera: 'static', sfx: 'pop' };
/** An answer of the strict viewer, the same score for everything. */
export const judged = (n: number, over: object = {}) => JSON.stringify({ scores: { clarity: n, hook: n, stakes: n, tension: n, humor: n, payoff: n }, leaveAt: n < 4 ? 3 : 0, why: 'Omdat.', fixes: n < 4 ? ['Scène 3: laat zien wat er misgaat.'] : [], ...over });

export const tellings = JSON.stringify({ tellings: [1, 2, 3].map((n) => ({ plan: { hero: 'h', want: 'w', stakes: 's', question: 'q', runningJoke: 'r', payoff: 'p' }, text: `Verteld verhaal ${n}.` })) });

export const scriptFor = (title: string) => ({
  hooks: Array.from({ length: 10 }, (_, i) => ({ text: `${title} hook ${i}`, why: 'w', scores: Object.fromEntries(SF_HOOK_CRITERIA.map((c) => [c, i === 1 ? 5 : 3])) })),
  openings: ['ruimteschip', 'castle', 'forest'].map((setting) => ({ ...look, setting })),
  scenes: Array.from({ length: 6 }, (_, i) => ({ ...look, line: `${title} ${words(13)} ${i}.`, setting: 'castle' })),
  endings: ['Right?', 'Agree?'].map((line) => ({ ...look, line: `${words(12)} ${line}`, setting: 'market' })),
  titles: [1, 2, 3, 4, 5].map((n) => `${title} titel ${n}`),
  descriptions: ['a', 'b', 'c'],
  hashtags: ['geschiedenis', '#Ridder!', 'shorts'],
  thumbnailTexts: ['WHAT?', 'NO WAY', 'REALLY'],
  seoScore: 70,
  retentionScore: 140,
  scoreWhy: 'Inschatting.',
  why: 'Sterk.',
  sources: [1, 99],
});

export function scripted(answer?: (req: GenerateRequest, n: number) => string | undefined) {
  const asked: GenerateRequest[] = [];
  const model: ModelProvider = {
    id: 'fake',
    demo: false,
    check: async () => ({ state: 'connected', id: 'fake', detail: 'ok', meta: { standard: 'claude-sonnet-5-5' } }),
    generate: async (req) => {
      asked.push(req);
      const title = /Title of the idea: (.+)/.exec(req.prompt)?.[1];
      const text =
        answer?.(req, asked.length) ??
        (title
          ? JSON.stringify(scriptFor(title))
          : /in three really different ways/.test(req.prompt)
            ? tellings
          : /WHICH OPENING STOPS/.test(req.prompt)
            ? JSON.stringify({ openings: [{ hook: 2, picture: 1, stop: 4, why: 'Raar.' }] })
          : /test audience/.test(req.system ?? '')
            ? JSON.stringify({ best: 2, unclear: ['Wie is de ridder?'], better: [] })
          : /CORRECT THE FACTS/.test(req.prompt)
            ? JSON.stringify({ lines: [{ scene: 3, line: `Verbeterd ${words(12)}.` }] })
          : /impatient viewer/.test(req.system ?? '')
            ? judged(5)
          : /strict fact checker/.test(req.system ?? '')
            ? JSON.stringify({ issues: ['scène 3: jaartal staat niet in de bron'], claims: [{ text: 'Een ridder vocht.', kind: 'fact', sources: [1, 99] }, { text: 'x', kind: 'onzin', sources: [] }], strongest: 1, summary: 'Goed.' })
            : JSON.stringify(Array.from({ length: 12 }, (_, i) => ({ title: `Idee${i}`, angle: 'hoek', scores: { ...Object.fromEntries(SF_CRITERIA.map((c) => [c, /Risk|competition/.test(c) ? 1 : 4])), reliability: i === 0 ? 1 : 4 }, sources: i === 1 ? [77] : [1] }))));
      return { text, model: 'claude-sonnet-5-5', demo: false, usage: { inputTokens: 1000, outputTokens: 1000 } };
    },
    research: async () => ({ text: 'Een ridder vocht in 1300. [1]', sources: [{ url: 'https://www.britannica.com/a', title: 'Ridders', quote: 'q' }], queries: ['ridders'], searches: 1, model: 'claude-sonnet-5-5', demo: false, usage: { inputTokens: 1000, outputTokens: 200 } }),
  };
  return { model, asked };
}

/** As if a trial with one Short went well before, so orders for more may start. */
export const unlock = (app: App) =>
  void app.store.putDocument(SHORT_FACTORY, { id: 'proef', pilot: true, test: false, status: 'done', ideas: [], sources: [], log: [], createdAt: '2026-01-01', shorts: [{ id: 'p', scenes: [], titles: [''], titleIndex: 0, render: { state: 'done' }, voice: { state: 'done' }, checks: [{ id: 'aspect', state: 'ok' }] }] } as never);

export function liveApp(answer?: (req: GenerateRequest, n: number) => string | undefined, over: Partial<Parameters<typeof createApp>[0]> = {}) {
  const { model, asked } = scripted(answer);
  const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => NOW, providers: { model }, voice, cartoon: engine(), ...over });
  unlock(app);
  // More than one Short per order only exists in this mode.
  app.usage.updateSettings({ mode: 'full' });
  return { app, asked };
}

export async function approved(app: App, input: { order?: string; count?: number } = {}) {
  const made = await app.shortFactory.create({ order: input.order ?? 'Maak 2 shorts over vreemde ridders', count: input.count });
  const waiting = await app.shortFactory.start(made.id);
  // As the approve route does: the research is booked on this order.
  await withUsage({ jobId: app.shortFactory.jobFor(waiting.approvalId!), purpose: 'test' }, () => app.registry.approveAndRun(waiting.approvalId!));
  await app.shortFactory.get(made.id);
  return app.shortFactory.idle(made.id);
}
