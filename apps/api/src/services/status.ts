import { execFile } from 'node:child_process';
import type { AppMode, ConnectionStatus, ProviderCheck, ProviderKind } from '@sbos/types';
import type { Providers } from '@sbos/providers';

const CACHE_MS = 60_000;
const CHECK_TIMEOUT_MS = 8_000;

/**
 * Real connection checks for every provider, cached for a minute.
 * Graphify is marked stale when its indexed commit is not the local HEAD.
 */
export class StatusService {
  private cache: { at: number; value: ConnectionStatus[] } | undefined;
  private inflight: Promise<ConnectionStatus[]> | undefined;
  private readonly lastOk = new Map<ProviderKind, string>();

  constructor(
    private readonly providers: Providers,
    readonly mode: AppMode,
    private readonly now: () => Date,
    private readonly localHead: () => Promise<string | undefined> = async () => undefined,
  ) {}

  async get(refresh = false): Promise<ConnectionStatus[]> {
    if (!refresh && this.cache && this.now().getTime() - this.cache.at < CACHE_MS) return this.cache.value;
    this.inflight ??= this.checkAll().finally(() => (this.inflight = undefined));
    return this.inflight;
  }

  private async checkAll(): Promise<ConnectionStatus[]> {
    const entries: [ProviderKind, { check(): Promise<ProviderCheck> }][] = [
      ['model', this.providers.model],
      ['graphify', this.providers.graphify],
      ['github', this.providers.github],
      ['video', this.providers.video],
      ['youtube', this.providers.youtube],
    ];
    const [results, head] = await Promise.all([Promise.all(entries.map(([, p]) => withTimeout(p.check()))), this.localHead().catch(() => undefined)]);
    const checkedAt = this.now().toISOString();
    const value = entries.map(([provider], i): ConnectionStatus => {
      const result = results[i];
      if (result.state === 'connected') this.lastOk.set(provider, checkedAt);
      const status: ConnectionStatus = { provider, ...result, checkedAt, lastOkAt: this.lastOk.get(provider) };
      if (provider === 'graphify' && result.state === 'connected' && head) {
        const indexed = String(result.meta?.commitSha ?? '');
        status.meta = { ...status.meta, localHead: head };
        status.stale = !!indexed && !head.startsWith(indexed) && !indexed.startsWith(head);
      }
      return status;
    });
    this.cache = { at: this.now().getTime(), value };
    return value;
  }
}

async function withTimeout(promise: Promise<ProviderCheck>): Promise<ProviderCheck> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<ProviderCheck>((resolve) => {
    timer = setTimeout(() => resolve({ state: 'error', id: 'timeout', detail: `Geen antwoord binnen ${CHECK_TIMEOUT_MS / 1000} s.` }), CHECK_TIMEOUT_MS);
  });
  try {
    return await Promise.race([promise.catch((err: unknown): ProviderCheck => ({ state: 'error', id: 'error', detail: err instanceof Error ? err.message : 'Onbekende fout' })), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/** HEAD of the local git checkout, if there is one. */
export function gitHead(repoDir: string): () => Promise<string | undefined> {
  return () =>
    new Promise((resolve) => {
      execFile('git', ['rev-parse', 'HEAD'], { cwd: repoDir, timeout: 3000 }, (err, stdout) => resolve(err ? undefined : stdout.trim() || undefined));
    });
}
