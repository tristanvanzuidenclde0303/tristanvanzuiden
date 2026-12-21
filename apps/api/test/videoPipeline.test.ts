import { aspectFilter, renderArgs, type VideoProvider } from '@sbos/providers';
import { pipelineSteps } from '@sbos/types';
import { createApp } from '../src/app';
import { NOW, demoVideoJob } from './helpers';

const makeApp = () => createApp({ env: {}, mode: 'demo', dbPath: ':memory:', now: () => NOW, seedDemo: false });

/** A provider whose render never finishes on its own, or finishes the way the test says. */
function fakeProvider(result: () => Awaited<ReturnType<VideoProvider['poll']>>): VideoProvider {
  return {
    id: 'fake',
    label: 'fake',
    external: false,
    demo: false,
    supports: ['trim', 'vertical', 'thumbnail', 'subtitles', 'captions', 'text_overlay', 'select_clips', 'separate_clips'],
    describeTransfer: () => 'niets',
    start: async () => ({ providerJobId: 'p1' }),
    poll: async () => result(),
    cancel: async () => undefined,
  } as unknown as VideoProvider;
}

function serviceWith(app: ReturnType<typeof makeApp>, provider: VideoProvider) {
  const Ctor = app.video.constructor as new (d: unknown) => typeof app.video;
  return new Ctor({ store: app.store, blobs: app.videoBlobs, provider, approvals: app.docs.approvals, now: () => NOW, demo: true, pollMs: 60_000 });
}

describe('video render statuses', () => {
  it('shows "geannuleerd" after a cancel, not "mislukt", and keeps it when the provider answers late', async () => {
    const app = makeApp();
    const { job } = demoVideoJob(app);
    const svc = serviceWith(app, fakeProvider(() => ({ state: 'completed', progress: 100, outputUrl: 'x://late' })));
    await svc.start(job.id);
    const cancelled = await svc.cancel(job.id);
    expect(cancelled).toMatchObject({ status: 'cancelled', error: 'Geannuleerd door jou.' });
    await svc.tick();
    expect((await svc.get(job.id))?.status).toBe('cancelled');
    svc.stop();
    app.close();
  });

  it('never calls a render "voltooid" when it produced no file', async () => {
    const app = makeApp();
    const { job, project } = demoVideoJob(app);
    const svc = serviceWith(app, fakeProvider(() => ({ state: 'completed', progress: 100, outputs: [] })));
    await svc.start(job.id);
    await svc.tick();
    expect(await svc.get(job.id)).toMatchObject({ status: 'failed', error: expect.stringMatching(/geen bestand/) });
    expect(svc.getProject(project.id)?.history?.at(-1)?.text).toBe('Render mislukt');
    svc.stop();
    app.close();
  });

  it('marks an FFmpeg failure as failed with its reason', async () => {
    const app = makeApp();
    const { job } = demoVideoJob(app);
    const svc = serviceWith(app, fakeProvider(() => ({ state: 'failed', progress: 30, error: 'FFmpeg stopte met code 1.' })));
    await svc.start(job.id);
    await svc.tick();
    expect(await svc.get(job.id)).toMatchObject({ status: 'failed', error: 'FFmpeg stopte met code 1.' });
    svc.stop();
    app.close();
  });
});

describe('Content Pipeline', () => {
  it('follows the project through ten steps and never skips your approval', async () => {
    const app = makeApp();
    const { project, job } = demoVideoJob(app);
    const stages = () => pipelineSteps(app.video.getProject(project.id)!, app.video.list());
    expect(stages().map((s) => s.stage)).toEqual(['source', 'fragments', 'clips', 'subtitles', 'thumbnail', 'copy', 'review', 'approved', 'exported', 'ready']);
    expect(stages().filter((s) => s.done).map((s) => s.stage)).toEqual(['source', 'fragments', 'thumbnail']);

    app.video.updateProject(project.id, {
      edits: { aspect: '9:16', clips: [{ start: 1, end: 3 }], subtitles: { cues: [{ start: 1, end: 2, text: 'Hoi' }], burnIn: false } },
      description: 'Over sparen',
    });
    expect(() => app.video.setStage(project.id, 'ready')).toThrow(/Keur de video eerst goed/);
    app.video.setStage(project.id, 'review');
    app.video.setStage(project.id, 'approve');
    expect(() => app.video.setStage(project.id, 'ready')).toThrow(/nog geen voltooide render/);

    // A finished render with a result counts as exported.
    app.store.putDocument('video_jobs', { ...job, status: 'completed', outputUrl: 'demo://video/x.mp4', outputAssetIds: [] });
    const ready = app.video.setStage(project.id, 'ready');
    expect(ready.readyToPublishAt).toBe(NOW.toISOString());
    expect(stages().every((s) => s.done)).toBe(true);
    expect(ready.history?.map((h) => h.text)).toEqual(['Project gemaakt van intro.mp4', 'Ter review gezet', 'Door jou goedgekeurd', 'Klaar gezet om handmatig te publiceren']);

    // A failed render does not count.
    app.store.putDocument('video_jobs', { ...job, status: 'failed', outputUrl: undefined });
    expect(stages().find((s) => s.stage === 'exported')?.done).toBe(false);
    app.close();
  });
});

describe('9:16 crop focus', () => {
  it('keeps the centre by default and crops at the chosen point otherwise', () => {
    expect(aspectFilter('9:16')).toBe('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1');
    expect(aspectFilter('9:16', 0.2)).toBe('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920:(iw-1080)*0.2:(ih-1920)*0.5,setsar=1');
    expect(aspectFilter('9:16', 7, -1)).toContain('crop=1080:1920:(iw-1080)*1:(ih-1920)*0');
    const args = renderArgs({ input: 'in.mp4', output: 'out.mp4', ranges: [], aspect: '9:16', focus: { x: 0.8 }, hasAudio: false });
    expect(args.join(' ')).toContain('(iw-1080)*0.8');
  });

  it('refuses a focus outside the picture', () => {
    const app = makeApp();
    const { project } = demoVideoJob(app);
    expect(() => app.video.updateProject(project.id, { edits: { aspect: '9:16', focusX: 1.5 } })).toThrow(/binnen het beeld/);
    app.close();
  });
});
