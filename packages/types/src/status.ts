/** Demo Mode shows labelled sample data; Live Mode shows only your own data and real providers. */
export const APP_MODES = ['live', 'demo'] as const;
export type AppMode = (typeof APP_MODES)[number];

export type ProviderKind = 'model' | 'graphify' | 'github' | 'video' | 'youtube';

/**
 * Real connection state of a provider, from an actual check:
 * - connected: the last check reached the service
 * - not_configured: required env variables are missing (Live Mode never falls back to mock)
 * - error: configured, but the check failed
 * - demo: a local mock, only possible in Demo Mode
 */
export type ConnectionState = 'connected' | 'not_configured' | 'error' | 'demo';

export interface ProviderCheck {
  state: ConnectionState;
  /** Provider id, e.g. "anthropic", "mcp", "rest", "mock", "none". */
  id: string;
  /** Human-readable status line (never contains secrets). */
  detail: string;
  /** Extra facts safe to show, e.g. repository, indexed commit, node count. */
  meta?: Record<string, string | number | boolean>;
}

export interface ConnectionStatus extends ProviderCheck {
  provider: ProviderKind;
  checkedAt: string;
  /** Time of the last successful check, if any. */
  lastOkAt?: string;
  /** True when the data behind this status is known to be out of date (e.g. Graphify index behind local HEAD). */
  stale?: boolean;
}

export interface SystemStatus {
  mode: AppMode;
  providers: ConnectionStatus[];
}
