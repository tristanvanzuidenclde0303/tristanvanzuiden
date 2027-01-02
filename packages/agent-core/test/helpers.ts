import type { BrainEntity, EntityQuery, NewBrainEntity } from '@sbos/types';
import { MockGitHubClient, MockGraphifyClient, MockModelProvider, MockVideoProvider } from '@sbos/providers';
import {
  ALL_TOOLS,
  InMemoryApprovals,
  InMemoryChangeSets,
  InMemoryContentStore,
  InMemoryLogs,
  InMemoryNotifications,
  ToolRegistry,
  createInsights,
  type MemoryPort,
  type ToolDeps,
} from '../src';

export class FakeMemory implements MemoryPort {
  items: BrainEntity[] = [];
  async search(q: EntityQuery) {
    return this.items.filter((e) => (!q.kind || e.kind === q.kind) && (!q.q || e.title.includes(q.q)));
  }
  async save(input: NewBrainEntity) {
    const at = '2026-12-17T09:00:00.000Z';
    const entity: BrainEntity = {
      id: `ent_${this.items.length + 1}`,
      kind: input.kind,
      title: input.title,
      content: input.content ?? '',
      priority: input.priority ?? 'none',
      tags: input.tags ?? [],
      status: input.status ?? 'open',
      relations: input.relations ?? [],
      source: { origin: input.source?.origin ?? 'user', capturedAt: at },
      meta: input.meta ?? {},
      createdAt: at,
      updatedAt: at,
    };
    this.items.push(entity);
    return entity;
  }
}

/** Records which video jobs were started; a real start happens only after approval. */
export class FakeVideoJobs {
  started: string[] = [];
  suggestions: { projectId: string; field: string; text: string }[] = [];
  async get(id: string) {
    return this.started.includes(id) ? ({ id, status: 'queued', demo: true, external: false } as never) : undefined;
  }
  async describe(id: string) {
    return `Provider: mock (DEMO DATA)\nJob: ${id}`;
  }
  async start(id: string) {
    this.started.push(id);
    return { id, status: 'queued', demo: true, external: false } as never;
  }
  async saveSuggestion(projectId: string, field: 'hooks' | 'caption', text: string) {
    this.suggestions.push({ projectId, field, text });
  }
}

export function setup(files: Record<string, string> = {}) {
  const memory = new FakeMemory();
  const github = new MockGitHubClient(files);
  const deps: ToolDeps = {
    memory,
    content: new InMemoryContentStore(),
    changes: new InMemoryChangeSets(),
    notifications: new InMemoryNotifications(),
    model: new MockModelProvider(),
    video: new MockVideoProvider(),
    videoJobs: new FakeVideoJobs(),
    graphify: new MockGraphifyClient(),
    github,
    insights: createInsights(() => memory.items, async () => 0, () => new Date('2026-12-17T09:00:00Z')),
    now: () => new Date('2026-12-17T09:00:00Z'),
  };
  const approvals = new InMemoryApprovals();
  const logs = new InMemoryLogs();
  const registry = new ToolRegistry(deps, approvals, logs);
  for (const tool of ALL_TOOLS) registry.register(tool);
  return { registry, deps, approvals, logs, memory, github, videoJobs: deps.videoJobs as FakeVideoJobs };
}
