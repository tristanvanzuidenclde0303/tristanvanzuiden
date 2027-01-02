import type { ProviderCheck } from '@sbos/types';
import { StatusService } from '../src/services/status';
import { NOW } from './helpers';

const provider = (check: () => Promise<ProviderCheck>) => ({ check }) as never;

describe('status service', () => {
  const ok = (meta?: ProviderCheck['meta']) => provider(async () => ({ state: 'connected', id: 'x', detail: 'ok', meta }));

  it('marks Graphify stale when its indexed commit is not the local HEAD', async () => {
    const providers = { model: ok(), github: ok(), video: ok(), graphify: ok({ commitSha: '5697b9c' }), youtube: ok() };
    const [, graphify] = await new StatusService(providers, 'live', () => NOW, async () => 'abcdef0123').get();
    expect(graphify).toMatchObject({ provider: 'graphify', stale: true, meta: { commitSha: '5697b9c', localHead: 'abcdef0123' } });
    const [, fresh] = await new StatusService(providers, 'live', () => NOW, async () => '5697b9c7971c9c').get();
    expect(fresh.stale).toBe(false);
  });

  it('turns a throwing check into an error state and keeps the last good time', async () => {
    let fail = false;
    const graphify = provider(async () => {
      if (fail) throw new Error('Graphify HTTP 502');
      return { state: 'connected', id: 'mcp', detail: 'ok' };
    });
    const service = new StatusService({ model: ok(), github: ok(), video: ok(), graphify, youtube: ok() }, 'live', () => NOW);
    const first = (await service.get())[1];
    fail = true;
    const second = (await service.get(true))[1];
    expect(second).toMatchObject({ state: 'error', detail: 'Graphify HTTP 502', lastOkAt: first.checkedAt });
  });

  it('caches results unless a refresh is asked for', async () => {
    const check = vi.fn(async (): Promise<ProviderCheck> => ({ state: 'connected', id: 'x', detail: 'ok' }));
    const service = new StatusService({ model: provider(check), github: ok(), video: ok(), graphify: ok(), youtube: ok() }, 'live', () => NOW);
    await service.get();
    await service.get();
    expect(check).toHaveBeenCalledTimes(1);
    await service.get(true);
    expect(check).toHaveBeenCalledTimes(2);
  });
});
