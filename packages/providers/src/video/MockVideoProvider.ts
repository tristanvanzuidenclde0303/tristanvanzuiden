import { VIDEO_OPERATIONS, type ProviderCheck } from '@sbos/types';
import type { VideoProvider, VideoRenderState } from './VideoProvider';

/**
 * Demo Mode only. Simulates a provider: each poll moves a job one step
 * (queued → processing → completed). No file is made; the result is a
 * demo:// address labelled DEMO DATA.
 */
export class MockVideoProvider implements VideoProvider {
  readonly id = 'mock';
  readonly demo = true;
  readonly external = false;
  readonly supports = VIDEO_OPERATIONS;
  private readonly jobs = new Map<string, number>();
  private counter = 0;

  async check(): Promise<ProviderCheck> {
    return { state: 'demo', id: this.id, detail: 'Lokale videosimulatie (alleen Demo Mode). Er wordt geen echte video gemaakt.' };
  }

  describeTransfer(): string {
    return 'DEMO DATA: gesimuleerd. Er gaat niets naar buiten en er wordt geen echte video gemaakt.';
  }

  async start(): Promise<{ providerJobId: string }> {
    const id = `mock_${++this.counter}`;
    this.jobs.set(id, 0);
    return { providerJobId: id };
  }

  async poll(id: string): Promise<VideoRenderState> {
    const step = this.jobs.get(id);
    if (step === undefined) return { state: 'failed', progress: 0, error: 'Demo-job bestaat niet meer (de app is herstart).' };
    this.jobs.set(id, step + 1);
    if (step >= 2) return { state: 'completed', progress: 100, outputUrl: `demo://video/${id}.mp4` };
    return { state: step === 0 ? 'queued' : 'processing', progress: step * 50 };
  }
}
