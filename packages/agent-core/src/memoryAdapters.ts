import type { ApprovalRequest, ChangeSet, ContentDraft, ToolCallLog } from '@sbos/types';
import type {
  ApprovalStorePort,
  ChangeSetStorePort,
  ContentStorePort,
  LogSinkPort,
  NotificationStorePort,
  PreparedNotification,
} from './ports';

/** Simple in-memory stores for tests and the demo mode. */
export class InMemoryApprovals implements ApprovalStorePort {
  private readonly items = new Map<string, ApprovalRequest>();
  async create(r: ApprovalRequest) {
    this.items.set(r.id, structuredClone(r));
    return structuredClone(r);
  }
  async get(id: string) {
    const r = this.items.get(id);
    return r ? structuredClone(r) : undefined;
  }
  async update(id: string, patch: Partial<ApprovalRequest>) {
    const r = this.items.get(id);
    if (!r) throw new Error(`Approval ${id} not found`);
    const next = { ...r, ...patch };
    this.items.set(id, next);
    return structuredClone(next);
  }
  async list() {
    return [...this.items.values()].map((r) => structuredClone(r)).reverse();
  }
}

export class InMemoryLogs implements LogSinkPort {
  readonly entries: ToolCallLog[] = [];
  async append(entry: ToolCallLog) {
    this.entries.push(entry);
    if (this.entries.length > 1000) this.entries.shift();
  }
  async list(limit = 100) {
    return this.entries.slice(-limit).reverse();
  }
}

class MapStore<T extends { id: string }> {
  protected readonly items = new Map<string, T>();
  async save(item: T) {
    this.items.set(item.id, structuredClone(item));
    return structuredClone(item);
  }
  async get(id: string) {
    const item = this.items.get(id);
    return item ? structuredClone(item) : undefined;
  }
  async list() {
    return [...this.items.values()].map((i) => structuredClone(i)).reverse();
  }
}

export class InMemoryContentStore extends MapStore<ContentDraft> implements ContentStorePort {}
export class InMemoryChangeSets extends MapStore<ChangeSet> implements ChangeSetStorePort {}
export class InMemoryNotifications extends MapStore<PreparedNotification> implements NotificationStorePort {}
