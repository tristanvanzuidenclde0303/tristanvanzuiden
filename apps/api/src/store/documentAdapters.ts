import type { ApprovalRequest, ChangeSet, ContentDraft, ToolCallLog } from '@sbos/types';
import type {
  ApprovalStorePort,
  ChangeSetStorePort,
  ContentStorePort,
  LogSinkPort,
  NotificationStorePort,
  PreparedNotification,
} from '@sbos/agent-core';
import type { BrainStore } from './BrainStore';

export const COLLECTIONS = {
  approvals: 'approvals',
  logs: 'tool_logs',
  content: 'content_drafts',
  changes: 'change_sets',
  notifications: 'notifications',
  automationRuns: 'automation_runs',
  voice: 'voice_turns',
  settings: 'settings',
} as const;

export function documentAdapters(store: BrainStore) {
  const approvals: ApprovalStorePort = {
    async create(r) {
      return store.putDocument(COLLECTIONS.approvals, r);
    },
    async get(id) {
      return store.getDocument<ApprovalRequest>(COLLECTIONS.approvals, id);
    },
    async update(id, patch) {
      const current = store.getDocument<ApprovalRequest>(COLLECTIONS.approvals, id);
      if (!current) throw new Error(`Goedkeuring ${id} bestaat niet.`);
      return store.putDocument(COLLECTIONS.approvals, { ...current, ...patch });
    },
    async list() {
      return store.listDocuments<ApprovalRequest>(COLLECTIONS.approvals);
    },
  };
  const logs: LogSinkPort = {
    async append(entry) {
      store.putDocument(COLLECTIONS.logs, entry);
    },
    async list(limit = 100) {
      return store.listDocuments<ToolCallLog>(COLLECTIONS.logs, limit);
    },
  };
  const content: ContentStorePort = {
    async save(d) {
      return store.putDocument(COLLECTIONS.content, d);
    },
    async get(id) {
      return store.getDocument<ContentDraft>(COLLECTIONS.content, id);
    },
    async list() {
      return store.listDocuments<ContentDraft>(COLLECTIONS.content);
    },
  };
  const changes: ChangeSetStorePort = {
    async save(c) {
      return store.putDocument(COLLECTIONS.changes, c);
    },
    async get(id) {
      return store.getDocument<ChangeSet>(COLLECTIONS.changes, id);
    },
    async list() {
      return store.listDocuments<ChangeSet>(COLLECTIONS.changes);
    },
  };
  const notifications: NotificationStorePort = {
    async save(n) {
      return store.putDocument(COLLECTIONS.notifications, n);
    },
    async list() {
      return store.listDocuments<PreparedNotification>(COLLECTIONS.notifications);
    },
  };
  return { approvals, logs, content, changes, notifications };
}
