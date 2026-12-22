import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CartoonRenderer, mixTrack } from '@sbos/providers';
import { SF_FPS } from '@sbos/types';

const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0 && spawnSync('ffprobe', ['-version']).status === 0;

describe.skipIf(!hasFfmpeg)('Short Factory montage with FFmpeg (only runs when ffmpeg is installed)', () => {
  it('turns pictures, sound and a subtitle into a vertical video with sound', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sbos-sff-'));
    const at = (f: string) => join(dir, f);
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', `color=c=navy:s=1080x1920:r=${SF_FPS}:d=2`, '-f', 'mjpeg', at('in.mjpeg')]);
    spawnSync('ffmpeg', ['-y', '-f', 'lavfi', '-i', 'color=c=white:s=400x80', '-frames:v', '1', at('sub.png')]);
    const mix = mixTrack([{ durationSec: 2, sfx: 'drum' }]);
    writeFileSync(at('a.wav'), mix.wav);
    const r = new CartoonRenderer();
    await r.render({ frames: at('in.mjpeg'), audio: at('a.wav'), layers: [{ path: at('sub.png'), x: 0.5, y: 0.75, start: 1, end: 2 }], durationSec: mix.durationSec, output: at('out.mp4') });
    const probe = await r.probe(at('out.mp4'));
    expect(probe).toMatchObject({ width: 1080, height: 1920, hasAudio: true, hasVideo: true });
    expect(Math.abs(probe.durationSec! - 2)).toBeLessThan(0.15);
    await r.poster(at('out.mp4'), at('p.jpg'), 0.5);
    expect(readFileSync(at('p.jpg')).length).toBeGreaterThan(500);
    // The subtitle is there only in its own second: one bright pixel in the middle of it, dark before.
    const light = (sec: number) => spawnSync('ffmpeg', ['-v', 'error', '-ss', String(sec), '-i', at('out.mp4'), '-frames:v', '1', '-vf', 'crop=2:2:540:1440,format=gray', '-f', 'rawvideo', '-']).stdout[0];
    expect(light(0.5)).toBeLessThan(80);
    expect(light(1.5)).toBeGreaterThan(200);
  }, 60_000);
});
