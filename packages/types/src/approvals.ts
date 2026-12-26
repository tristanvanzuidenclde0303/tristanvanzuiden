import type { CostPlan } from './costs';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';

/** The fixed facts every approval shows, so you never have to read raw JSON to know what happens. */
export interface ApprovalDetails {
  /** What happens, in plain words. */
  action: string;
  /** Where it happens: a repository and branch, a provider, a draft. */
  target: string;
  /** What leaves this computer, or "Niets" when it stays local. */
  sends: string;
  /** Files that are written, deleted or sent. */
  files: { path: string; change: string }[];
}

export interface ApprovalEditableField {
  key: string;
  label: string;
}

export interface ApprovalEvent {
  at: string;
  kind: 'edited' | 'retried';
  note?: string;
  /** For "edited": the input before the edit. For "retried": the error of the failed attempt. */
  previousInput?: unknown;
  error?: string;
}

/** What to weigh before you say yes; worked out when the card is shown, never stored. */
export interface ApprovalCheck {
  /** Empty = this costs nothing. */
  cost?: CostPlan;
  connector: string;
  /** Whether the rights of what goes out were checked. */
  rights: { ok: boolean; text: string };
  risks: string[];
  /** Title and description that go out with a video. */
  title?: string;
  description?: string;
}

export interface ApprovalRequest {
  id: string;
  toolName: string;
  summary: string;
  /** Why the agent wants to do this. */
  rationale: string;
  input: unknown;
  /** Optional preview, e.g. a unified diff or the post text. */
  preview?: string;
  risk: RiskLevel;
  status: ApprovalStatus;
  requestedBy: 'user' | 'agent' | 'automation';
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
  result?: unknown;
  error?: string;
  details?: ApprovalDetails;
  check?: ApprovalCheck;
  /** Fields you may change before approving (filled in by the API, not stored). */
  editable?: ApprovalEditableField[];
  /** Edits and retries, oldest first. */
  history?: ApprovalEvent[];
}
