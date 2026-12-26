import type {
  BrandContext,
  ApprovalRequest,
  BrainEntity,
  ChangeSet,
  ContentDraft,
  EntityQuery,
  NewBrainEntity,
  ToolCallLog,
  VideoJob,
} from '@sbos/types';
import type { GitHubClient, GraphifyClient, ModelProvider, VideoProvider } from '@sbos/providers';

/** Personal Second Brain storage. Graphify is never used for this. */
export interface MemoryPort {
  search(query: EntityQuery): Promise<BrainEntity[]>;
  save(entity: NewBrainEntity): Promise<BrainEntity>;
}

export interface ContentStorePort {
  save(draft: ContentDraft): Promise<ContentDraft>;
  get(id: string): Promise<ContentDraft | undefined>;
  list(): Promise<ContentDraft[]>;
}

export interface ChangeSetStorePort {
  save(change: ChangeSet): Promise<ChangeSet>;
  get(id: string): Promise<ChangeSet | undefined>;
  list(): Promise<ChangeSet[]>;
}

export interface PreparedNotification {
  id: string;
  channel: 'email' | 'push' | 'chat';
  to: string;
  subject: string;
  body: string;
  status: 'draft';
  createdAt: string;
}

export interface NotificationStorePort {
  save(notification: PreparedNotification): Promise<PreparedNotification>;
  list(): Promise<PreparedNotification[]>;
}

export interface ApprovalStorePort {
  create(request: ApprovalRequest): Promise<ApprovalRequest>;
  get(id: string): Promise<ApprovalRequest | undefined>;
  update(id: string, patch: Partial<ApprovalRequest>): Promise<ApprovalRequest>;
  list(): Promise<ApprovalRequest[]>;
}

export interface LogSinkPort {
  append(entry: ToolCallLog): Promise<void>;
  list(limit?: number): Promise<ToolCallLog[]>;
}

/** Read-only views on the Second Brain (briefing, related ideas). */
export interface InsightsPort {
  get(id: string): Promise<BrainEntity | undefined>;
  today(): Promise<import('./tools/brain').TodayOverview>;
  relatedIdeas(about: BrainEntity): Promise<import('./services/insights').RelatedIdea[]>;
  /** Open tasks, most important first, with reasons. */
  priorities(): Promise<import('./services/insights').RankedTask[]>;
  /** Items linked to this one, either direction. */
  linked(about: BrainEntity): Promise<BrainEntity[]>;
  /** Sources and notes that fit a question or an item, with reasons. */
  relevantFiles(query: string, about?: BrainEntity): Promise<import('./services/insights').RelevantFile[]>;
}

/** Stored video jobs. A render only starts through the Approval Center. */
export interface VideoJobsPort {
  get(id: string): Promise<VideoJob | undefined>;
  /** Approval preview: what will happen and what leaves the computer. */
  describe(id: string): Promise<string>;
  start(id: string): Promise<VideoJob>;
  /** Keep generated hooks or a caption on a video project. */
  saveSuggestion(projectId: string, field: 'hooks' | 'caption' | 'description', text: string): Promise<void>;
}

/** YouTube releases: each part approved on its own, then one private upload. */
export interface YouTubeReleasePort {
  describePart(releaseId: string, part: import('@sbos/types').ReleasePart): Promise<{ preview: string; target: string }>;
  approvePart(releaseId: string, part: import('@sbos/types').ReleasePart, hash: string): Promise<import('@sbos/types').YouTubeRelease>;
  describeUpload(releaseId: string): Promise<{ preview: string; target: string; files: { path: string; change: string }[]; publishAt?: string }>;
  upload(releaseId: string, hash: string): Promise<import('@sbos/types').YouTubeRelease>;
  describePublish(releaseId: string): Promise<{ preview: string; target: string }>;
  publish(releaseId: string, videoId: string): Promise<import('@sbos/types').YouTubeRelease>;
}

/** A ready answer from stored figures: one spoken sentence or two, and the lines behind it. */
export interface Report {
  answer: string;
  lines: { title: string; detail: string }[];
}

export interface ReportsPort {
  costs(): Promise<Report>;
  channel(): Promise<Report & { origin: 'external' | 'demo' }>;
  nextShort(): Promise<Report>;
  /** Shorts that wait for you, with what still needs attention. */
  checkShorts(): Promise<Report & { problems: number }>;
}

/** Everything a tool may touch. Built once by the API and injected. */
export interface ToolDeps {
  memory: MemoryPort;
  content: ContentStorePort;
  changes: ChangeSetStorePort;
  notifications: NotificationStorePort;
  model: ModelProvider;
  video: VideoProvider;
  videoJobs: VideoJobsPort;
  graphify: GraphifyClient;
  github: GitHubClient;
  insights: InsightsPort;
  /** Where web research reports are kept; optional so older setups still run. */
  research?: { save(report: import('@sbos/types').ResearchReport): Promise<import('@sbos/types').ResearchReport> };
  /** Read-only market data (quote only; there is no order method). */
  market?: { quote(symbol: string): Promise<import('@sbos/providers').MarketQuote> };
  /** Virtual accounts and strategies; paper only. */
  trading?: {
    describe(change: import('./tools/trading').TradingChange): { action: string; target: string; preview: string };
    apply(change: import('./tools/trading').TradingChange): Promise<{ text: string }>;
  };
  /** Your Brand files for audience, tone of voice and house style; undefined when there are none. */
  brand?: () => Promise<BrandContext | undefined>;
  /** YouTube releases; absent in setups without the growth module. */
  youtubeReleases?: YouTubeReleasePort;
  /** Costs, channel figures and the story list, answered without a model. */
  reports?: ReportsPort;
  now: () => Date;
}
