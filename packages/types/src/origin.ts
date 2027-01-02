/**
 * Where a piece of data came from. The UI must always show this so the user
 * can tell Graphify (code), their own memory, GitHub, a model, or demo data apart.
 */
export type DataOrigin = 'user' | 'memory' | 'model' | 'graphify' | 'github' | 'external' | 'automation' | 'demo';

export interface Provenance {
  origin: DataOrigin;
  /** Free-form detail: model id, file path, URL, automation id… */
  detail?: string;
  /** ISO timestamp when the data was captured. */
  capturedAt: string;
}

export const DEMO_LABEL = 'DEMO DATA' as const;
