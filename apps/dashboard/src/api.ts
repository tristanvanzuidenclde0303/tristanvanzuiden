import type { Heard, WakeBackground, WakeEvent } from '@sbos/types';
import type { ScreenAnswer, ScreenMarket, ScreenMode, ScreenOverview, ScreenRead, ScreenSession, ScreenStyle } from '@sbos/types';
import type { Planning, PlanningSettings, WeekDay, WeekTask, WeekTaskState } from '@sbos/types';
import type {
  ChangeChecks,
  AnalysisKind,
  PaperAccount,
  Trade,
  TradeKind,
  TradeMetrics,
  TradingAnalysis,
  TradingEvaluation,
  RepoOverview,
  ChannelStats,
  ChannelDashboard,
  Experiment,
  PlannedVideo as PlannedVideoT,
  RecurringFormat,
  ReleasePart,
  RepurposeRun,
  ShortPackage,
  ShortVariant,
  UploadGoal,
  YouTubeConnection,
  YouTubeRelease,
  YtPeriod,
  SpeechCheck,
  RenderLayer,
  ContentFormat,
  ContentSource,
  Platform,
  LibraryAnswer,
  LibraryCategory,
  LibraryItem,
  LibrarySource,
  DayPlan,
  WeekPlan,
  WorkProposal,
  AppMode,
  ApprovalRequest,
  AuditEntry,
  AutomationDefinition,
  AutomationRun,
  AutomationDraftRef,
  SchedulerState,
  BrainEntity,
  Briefing,
  ChangeSet,
  ContentDraft,
  CommandRun,
  EntityQuery,
  FileRecord,
  RelationType,
  IdeaCluster,
  NextAction,
  SkillFile,
  SkillSummary,
  SystemStatus,
  ToolCallLog,
  ToolDescriptor,
  ToolResult,
  VideoAsset,
  GraphifyOverview,
  VideoJob,
  VideoOperation,
  VideoProject,
  ProviderCheck,
  VoiceTurn,
  CalendarView,
  FolderLink,
  FolderPreset,
  AgentId,
  AgentState,
  CompanyOverview,
  Job,
  JobPriority,
  Orchestration,
  UsageOverview,
  CostSettings,
  UsageRecord,
  ToolRegistryEntry,
  ClaudeSkill, SkillRegistryInfo,
  ResearchReport,
  ResearchPurpose,
  SavedSource,
  Asset,
  TopicIdea,
  PlannedVideo,
  PlanStage,
  RiskPolicy,
  KillSwitch,
  RiskAlert,
  RiskCheck,
  PriceAlert,
  AlertKind,
  TradingLogEntry,
  BacktestResult,
  MorningReport,
  TradingDailyReport,
  WatchItem,
  SfConnector,
  SfLanguage,
  SfLayer,
  SfLook, SfPart,
  SfRun,
  SfShort,
  Connector,
  ConnectorId,
  ConnectorSettings,
  Monetization,
  SfConfirm,
  SfGate,
  SfLessons,
  StockItem,
  StyleBible,
  VideoInsight,
  VoiceSettings,
  WeeklyReport,
  BotAccount,
  BotLimits,
  BotReport,
  IctView,
  BotTrade,
  RiskEvent,
  StopScope,
  StrategyBacktest,
  StrategyView,
  TradeSignal,
  TradingAgentView,
  TradingBotOverview,
  TradingStop,
} from '@sbos/types';
import { costKind, type CostLogRow, type CostPlan, type ProductionMode, type SecretCheck, type ShortSkill } from '@sbos/types';
import type { GraphEdge, GraphNode } from '@sbos/ui';
import { answerHeaders, askCosts, tellFree } from './costs/ask';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'sbos.apiToken';

/**
 * One JSON request. Paid work comes back with its costs first (428): then you decide, and only a yes is sent on.
 * No is not an error of the app, but the action did not happen, so the caller hears that in plain words.
 */
async function request<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}, quiet = false): Promise<T> {
  if (costKind(method, path) === 'free') tellFree();
  const token = sessionStorage.getItem(TOKEN_KEY);
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...extra,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      // Stopping the copilot must also arrive when this window is closing.
      keepalive: path.endsWith('/stop'),
    });
  } catch {
    throw new ApiError(0, 'De API is niet bereikbaar. Start hem met "npm run dev:api".');
  }
  if (res.status === 204) return undefined as T;
  if (res.headers?.get('x-cost-free')) tellFree();
  const data = (await res.json().catch(() => ({}))) as { error?: string; cost?: CostPlan };
  if (res.status === 428 && data.cost && quiet) throw new ApiError(428, data.error ?? 'Niet gestart. Er is niets uitgegeven.');
  if (res.status === 428 && data.cost) {
    const answer = await askCosts(data.cost, data.error ?? '');
    if (!answer) throw new ApiError(428, 'Niet gestart. Er is niets uitgegeven.');
    return request<T>(method, path, body, answerHeaders(answer));
  }
  if (!res.ok) throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
  return data as T;
}

/** Non-JSON requests: raw upload bodies and binary downloads (returns the Response for GET). */
async function send<T>(method: string, path: string, body?: Blob, type?: string): Promise<T> {
  const token = sessionStorage.getItem(TOKEN_KEY);
  let res: Response;
  try {
    res = await fetch(path, { method, body, headers: { ...(type ? { 'content-type': type } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  } catch {
    throw new ApiError(0, 'De API is niet bereikbaar. Start hem met "npm run dev:api".');
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
  }
  return (method === 'GET' ? res : await res.json()) as T;
}

function qs(params: Record<string, string | number | undefined>): string {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') s.set(k, String(v));
  const str = s.toString();
  return str ? `?${str}` : '';
}

const sf = (id: string, short?: string) => `/api/short-factory/${encodeURIComponent(id)}${short ? `/shorts/${encodeURIComponent(short)}` : ''}`;

export interface Health {
  ok: boolean;
  mode: AppMode;
  demoMode: boolean;
  time: string;
}

export interface GraphifyOAuthStatus {
  available: boolean;
  repository?: string;
  usesWorkspaceToken: boolean;
  mcpUrl?: string;
  connected: boolean;
  scope?: string;
  expiresAt?: string;
  connectedAt?: string;
  canRefresh: boolean;
}

export type TradeWithMetrics = Trade & { metrics: TradeMetrics };
/** Which of the ready-made titles, hooks, openings, endings and thumbnail texts to use. */
export interface SfPick {
  titleIndex?: number;
  hookIndex?: number;
  openingIndex?: number;
  endingIndex?: number;
  thumbnailIndex?: number;
  tempo?: number | 'auto';
  look?: SfLook;
  costOk?: boolean;
}
export type AssetDraft = Omit<Asset, 'id' | 'createdAt' | 'updatedAt' | 'file'>;

export const api = {
  setToken: (t: string) => (t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY)),
  health: () => request<Health>('GET', '/api/health'),
  /** Real connection checks; refresh forces a new check instead of the one-minute cache. */
  status: (refresh = false) => request<SystemStatus>('GET', `/api/status${refresh ? '?refresh=1' : ''}`),
  setMode: (mode: AppMode) => request<{ mode: AppMode }>('POST', '/api/mode', { mode }),

  entities: (q: EntityQuery = {}) => request<BrainEntity[]>('GET', `/api/entities${qs({ ...q })}`),
  entity: (id: string) =>
    request<{ entity: BrainEntity; related: BrainEntity[]; incoming: { sourceId: string; targetId: string; type: RelationType }[] }>('GET', `/api/entities/${id}`),
  files: (entityId: string) => request<FileRecord[]>('GET', `/api/entities/${entityId}/files`),
  uploadFile: (entityId: string, file: File) =>
    send<FileRecord>('POST', `/api/entities/${entityId}/files${qs({ name: file.name, type: file.type || undefined })}`, file, 'application/octet-stream'),
  deleteFile: (id: string) => request<void>('DELETE', `/api/files/${id}`),
  /** Fetches the file with the API token and hands it to the browser as a download. */
  downloadFile: async (file: FileRecord) => {
    const res = await send<Response>('GET', `/api/files/${file.id}`);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  // ---- library: files in categories, questions answered from your own files ----
  library: (q: { q?: string; category?: string; tag?: string; type?: string } = {}) => request<LibraryItem[]>('GET', `/api/library${qs(q)}`),
  libraryItem: (id: string) => request<LibraryItem & { preview: string }>('GET', `/api/library/${id}`),
  libraryUpload: (file: File, category: LibraryCategory, tags: string[] = []) =>
    send<LibraryItem>('POST', `/api/library/upload${qs({ name: file.name, type: file.type || undefined, category, tags: tags.join(',') || undefined })}`, file, 'application/octet-stream'),
  libraryUpdate: (id: string, patch: { title?: string; category?: LibraryCategory; tags?: string[] }) => request<LibraryItem>('PATCH', `/api/library/${id}`, patch),
  libraryDelete: (id: string) => request<{ deleted: true }>('POST', `/api/library/${id}/delete`, { confirm: true }),
  librarySummarize: (id: string) => request<LibraryItem>('POST', `/api/library/${id}/summarize`),
  libraryRetrieve: (question: string, category?: LibraryCategory) => request<LibrarySource[]>('POST', '/api/library/retrieve', { question, category }),
  folders: () => request<{ links: FolderLink[]; presets: FolderPreset[] }>('GET', '/api/folders'),
  linkFolder: (path: string, label?: string) => request<FolderLink>('POST', '/api/folders', { path, label }),
  syncFolder: (id: string) => request<FolderLink>('POST', `/api/folders/${id}/sync`, {}),
  unlinkFolder: (id: string, forget: boolean) => request<{ removed: number }>('POST', `/api/folders/${id}/unlink`, { forget }),
  // ---- AI Company OS ----
  company: () => request<CompanyOverview>('GET', '/api/company'),
  agents: () => request<AgentState[]>('GET', '/api/agents'),
  orchestrator: () => request<Orchestration[]>('GET', '/api/orchestrator'),
  pauseAgent: (id: AgentId) => request<{ paused: number }>('POST', `/api/agents/${encodeURIComponent(id)}/pause`, {}),
  resumeAgent: (id: AgentId) => request<{ resumed: number }>('POST', `/api/agents/${encodeURIComponent(id)}/resume`, {}),
  usage: () => request<UsageOverview>('GET', '/api/usage'),
  jobs: (q: { status?: string; agent?: string; limit?: number } = {}) => request<Job[]>('GET', `/api/jobs${qs(q)}`),
  job: (id: string) => request<{ job: Job; children: Job[] }>('GET', `/api/jobs/${encodeURIComponent(id)}`),
  createJob: (body: { text: string; agentId?: AgentId; priority?: JobPriority; scheduledFor?: string; contextId?: string; start?: boolean }) => request<Job>('POST', '/api/jobs', body),
  jobFromRun: (runId: string, body: { agentId?: AgentId; priority?: JobPriority; scheduledFor?: string; start?: boolean } = {}) => request<Job>('POST', `/api/jobs/from-run/${encodeURIComponent(runId)}`, body),
  jobAction: (id: string, action: 'start' | 'pause' | 'resume' | 'cancel') => request<Job>('POST', `/api/jobs/${encodeURIComponent(id)}/${action}`, {}),
  updateJob: (id: string, patch: { title?: string; priority?: JobPriority; agentId?: AgentId; scheduledFor?: string | null }) => request<Job>('PATCH', `/api/jobs/${encodeURIComponent(id)}`, patch),
  splitJob: (id: string, parts: { text: string; agentId?: AgentId }[]) => request<Job>('POST', `/api/jobs/${encodeURIComponent(id)}/split`, { parts }),
  costRecords: (limit = 50) => request<UsageRecord[]>('GET', `/api/costs/records${qs({ limit })}`),
  costLog: (limit = 100) => request<CostLogRow[]>('GET', `/api/costs/log${qs({ limit })}`),
  /** Holds no keys, tokens or payment details. */
  downloadCostLog: async () => {
    const res = await send<Response>('GET', '/api/costs/log.csv');
    const url = URL.createObjectURL(await res.blob());
    Object.assign(document.createElement('a'), { href: url, download: 'kostenlogboek.csv' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  },
  updateCosts: (patch: Partial<Omit<CostSettings, 'paused' | 'pausedAt' | 'dailyBudgetUsd' | 'weeklyBudgetUsd' | 'monthlyBudgetUsd' | 'maxCostPerJobUsd'>> & { dailyBudgetUsd?: number | null; weeklyBudgetUsd?: number | null; monthlyBudgetUsd?: number | null; maxCostPerJobUsd?: number | null }) => request<CostSettings>('PATCH', '/api/costs/settings', patch),
  setPaused: (paused: boolean) => request<CostSettings>('POST', '/api/costs/pause', { paused }),
  research: () => request<ResearchReport[]>('GET', '/api/research'),
  researchReport: (id: string) => request<ResearchReport>('GET', `/api/research/${encodeURIComponent(id)}`),
  deleteResearch: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/research/${encodeURIComponent(id)}`),
  /** Queues a web search for your approval; nothing is searched yet. */
  askResearch: (body: { question: string; purpose?: ResearchPurpose; maxSearches?: number }) => request<ToolResult<ResearchReport>>('POST', '/api/research', body),
  researchSources: () => request<SavedSource[]>('GET', '/api/research-sources'),
  addResearchSource: (body: { url: string; title: string; sourceDate?: string; note?: string; tags: string[] }) => request<SavedSource>('POST', '/api/research-sources', body),
  deleteResearchSource: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/research-sources/${encodeURIComponent(id)}`),
  summarizeResearchSource: (id: string) => request<ToolResult<ResearchReport>>('POST', `/api/research-sources/${encodeURIComponent(id)}/summarize`, {}),
  assets: () => request<Asset[]>('GET', '/api/assets'),
  /** The bytes of an asset, for drawing it into a scene. */
  assetBlob: async (id: string): Promise<Blob> => (await send<Response>('GET', `/api/assets/${encodeURIComponent(id)}/file?inline=1`)).blob(),
  createAsset: (body: AssetDraft) => request<Asset>('POST', '/api/assets', body),
  updateAsset: (id: string, patch: Partial<AssetDraft>) => request<Asset>('PATCH', `/api/assets/${encodeURIComponent(id)}`, patch),
  deleteAsset: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/assets/${encodeURIComponent(id)}`),
  ytTopics: () => request<TopicIdea[]>('GET', '/api/youtube/topics'),
  ytMakeTopics: (body: { theme: string; researchId?: string; count?: number; competitors?: string[] }) =>
    request<{ topics: TopicIdea[]; basedOn: { channel: boolean; research?: string; channelDetail?: string } }>('POST', '/api/youtube/topics', body),
  ytDeleteTopic: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/topics/${encodeURIComponent(id)}`),
  ytPlan: () => request<PlannedVideo[]>('GET', '/api/youtube/plan'),
  ytAddPlan: (body: { title: string; date: string; format?: 'long' | 'short'; topicId?: string; notes?: string }) => request<PlannedVideo>('POST', '/api/youtube/plan', body),
  ytUpdatePlan: (id: string, patch: { title?: string; date?: string; format?: 'long' | 'short'; stage?: PlanStage; notes?: string | null; packageId?: string | null; videoId?: string | null }) =>
    request<PlannedVideo>('PATCH', `/api/youtube/plan/${encodeURIComponent(id)}`, patch),
  ytDeletePlan: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/plan/${encodeURIComponent(id)}`),
  ytThumbnails: (id: string) => request<PlannedVideo>('POST', `/api/youtube/plan/${encodeURIComponent(id)}/thumbnails`, {}),
  shortSkills: () => request<ShortSkill[]>('GET', '/api/skills/shorts'),
  claudeSkills: () => request<ClaudeSkill[]>('GET', '/api/skills/claude'),
  skillRegistry: () => request<SkillRegistryInfo[]>('GET', '/api/skills/registry'),
  toolRegistry: () => request<ToolRegistryEntry[]>('GET', '/api/tool-registry'),
  setRunner: (on: boolean) => request<{ runnerOn: boolean }>('POST', '/api/jobs/runner', { on }),
  calendar: (days = 7, refresh = false) => request<CalendarView>('GET', `/api/calendar${qs({ days, refresh: refresh ? 1 : undefined })}`),
  libraryAsk: (question: string, category?: LibraryCategory) => request<LibraryAnswer>('POST', '/api/library/ask', { question, category }),
  remember: (text: string, sourceIds: string[] = []) => request<BrainEntity>('POST', '/api/library/remember', { text, sourceIds }),
  memories: () => request<BrainEntity[]>('GET', '/api/library/memories'),

  createEntity: (e: Partial<BrainEntity> & Pick<BrainEntity, 'kind' | 'title'>) => request<BrainEntity>('POST', '/api/entities', e),
  updateEntity: (id: string, patch: Partial<BrainEntity>) => request<BrainEntity>('PATCH', `/api/entities/${id}`, patch),
  deleteEntity: (id: string) => request<void>('DELETE', `/api/entities/${id}`),
  entityHistory: (id: string) => request<AuditEntry[]>('GET', `/api/entities/${id}/history`),

  planning: (start?: string) => request<Planning>('GET', `/api/planning${qs({ start })}`),
  addWeekTask: (t: WeekTaskInput) => request<WeekTask>('POST', '/api/planning/tasks', t),
  updateWeekTask: (id: string, t: Partial<WeekTaskInput>) => request<WeekTask>('PATCH', `/api/planning/tasks/${id}`, t),
  removeWeekTask: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/planning/tasks/${id}`),
  setWeekTask: (date: string, id: string, state: WeekTaskState) => request<WeekDay>('POST', `/api/planning/days/${date}/tasks/${id}`, { state }),
  finishDay: (date: string, rest: 'done' | 'moved' | 'skipped') => request<WeekDay>('POST', `/api/planning/days/${date}/finish`, { rest }),
  planningSettings: (s: { askAt?: string; holidayUntil?: string | null }) => request<PlanningSettings>('PATCH', '/api/planning/settings', s),

  workDay: (date?: string, capacity?: number) => request<DayPlan>('GET', `/api/work/day${qs({ date, capacity })}`),
  workWeek: (start?: string) => request<WeekPlan>('GET', `/api/work/week${qs({ start })}`),
  completeTask: (id: string) => request<{ task: BrainEntity; next?: BrainEntity }>('POST', `/api/work/tasks/${id}/complete`, {}),
  setDependency: (taskId: string, blockerId: string, remove = false) => request<BrainEntity>('POST', `/api/work/tasks/${taskId}/dependencies`, { blockerId, remove }),
  workProposals: () => request<WorkProposal[]>('GET', '/api/work/proposals'),
  proposalContext: (projectId?: string) => request<{ count: number; sends: string }>('GET', `/api/work/proposals/context${qs({ projectId })}`),
  proposeFromRules: () => request<WorkProposal>('POST', '/api/work/proposals', { source: 'rules' }),
  proposeFromModel: (text: string, projectId?: string) => request<WorkProposal>('POST', '/api/work/proposals', { source: 'model', request: text, projectId }),
  acceptChange: (proposalId: string, changeId: string) => request<WorkProposal>('POST', `/api/work/proposals/${proposalId}/changes/${changeId}/accept`, {}),
  rejectChange: (proposalId: string, changeId: string) => request<WorkProposal>('POST', `/api/work/proposals/${proposalId}/changes/${changeId}/reject`, {}),
  dismissProposal: (id: string) => request<void>('DELETE', `/api/work/proposals/${id}`),
  briefing: () => request<Briefing>('GET', '/api/brain/briefing'),
  nextAction: () => request<NextAction>('GET', '/api/brain/next-action'),
  stale: () => request<BrainEntity[]>('GET', '/api/brain/stale'),
  clusters: () => request<IdeaCluster[]>('GET', '/api/brain/clusters'),
  decisions: (q?: string) => request<BrainEntity[]>('GET', `/api/brain/decisions${qs({ q })}`),
  graph: () => request<{ nodes: GraphNode[]; edges: GraphEdge[]; total: number }>('GET', '/api/brain/graph'),

  /** Plan a command: nothing happens yet. */
  planCommand: (text: string, contextId?: string) => request<CommandRun>('POST', '/api/command/plan', { text, contextId }),
  startRun: (id: string) => request<CommandRun>('POST', `/api/command/runs/${id}/start`),
  run: (id: string) => request<CommandRun>('GET', `/api/command/runs/${id}`),
  runs: (limit = 8) => request<CommandRun[]>('GET', `/api/command/runs${qs({ limit })}`),
  /** Plan and run in one go (push-to-talk). demo: true marks what it stores as DEMO DATA (demo voice). */
  command: (text: string, demo = false, speech?: SpeechCheck, chat?: boolean) => request<{ run: CommandRun; reply: string; needsConfirmation: boolean }>('POST', '/api/command', { text, demo, speech, chat }),
  /** Runs a planned (voice) command after the user confirmed it, and waits for the result. */
  executeRun: (id: string) => request<{ run: CommandRun; reply: string; needsConfirmation: boolean }>('POST', `/api/command/runs/${id}/execute`, {}),
  tools: () => request<ToolDescriptor[]>('GET', '/api/tools'),
  runTool: <T = unknown>(name: string, input: unknown, rationale?: string) =>
    request<ToolResult<T>>('POST', `/api/tools/${name}`, { input, rationale }),
  graphifyOverview: () => request<GraphifyOverview>('GET', '/api/graphify/overview'),
  refreshGraphify: () => request<GraphifyOverview>('POST', '/api/graphify/refresh', {}),
  logs: (limit = 50) => request<ToolCallLog[]>('GET', `/api/logs${qs({ limit })}`),

  approvals: (status?: string) => request<ApprovalRequest[]>('GET', `/api/approvals${qs({ status })}`),
  /** The card already showed the costs, so your click is also the yes for that amount. */
  approve: (id: string, note?: string, shownUsd?: number) => request<ToolResult>('POST', `/api/approvals/${id}/approve`, { note }, shownUsd ? answerHeaders({ ok: shownUsd }) : {}),
  reject: (id: string, note?: string) => request<ApprovalRequest>('POST', `/api/approvals/${id}/reject`, { note }),
  editApproval: (id: string, changes: Record<string, string>, note?: string) => request<ApprovalRequest>('POST', `/api/approvals/${id}/edit`, { changes, note }),
  retryApproval: (id: string) => request<ApprovalRequest>('POST', `/api/approvals/${id}/retry`, {}),

  skills: () => request<{ skills: SkillSummary[]; problems: { path: string; problems: string[] }[] }>('GET', '/api/skills'),
  skillVersion: (name: string, version: string) => request<{ file: SkillFile; source: 'repo' | 'local'; text: string }>('GET', `/api/skills/${name}/versions/${version}`),
  nextSkillVersion: (name: string, part: 'major' | 'minor' | 'patch') => request<{ version: string }>('GET', `/api/skills/${name}/next-version${qs({ part })}`),
  saveSkillVersion: (name: string, text: string) => request<SkillSummary>('POST', `/api/skills/${name}/versions`, { text }),
  createSkill: (text: string) => request<SkillSummary>('POST', '/api/skills', { text }),
  proposeSkill: (p: unknown) => request<SkillSummary>('POST', '/api/skills/proposals', p),
  activateSkill: (name: string, version: string) => request<SkillSummary>('POST', `/api/skills/${name}/activate`, { version }),
  setSkillStatus: (name: string, status: 'active' | 'disabled') => request<SkillSummary>('POST', `/api/skills/${name}/status`, { status }),
  deleteSkillVersion: (name: string, version: string) => request<void>('DELETE', `/api/skills/${name}/versions/${version}`),
  prepareSkillChange: (name: string, version: string) => request<ChangeSet>('POST', `/api/skills/${name}/versions/${version}/prepare-change`, {}),
  downloadSkill: async (name: string, version: string) => {
    const res = await send<Response>('GET', `/api/skills/${name}/versions/${version}/file`);
    const url = URL.createObjectURL(await res.blob());
    Object.assign(document.createElement('a'), { href: url, download: `${name}-${version}.skill.json` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },

  drafts: () => request<ContentDraft[]>('GET', '/api/content/drafts'),
  /** New version: feedback, a new goal/audience/tone, or your own text. */
  reviseDraft: (id: string, input: { feedback?: string; brief?: { goal?: string; audience?: string; style?: string }; text?: string }) =>
    request<ContentDraft>('POST', `/api/content/drafts/${id}/versions`, input),
  submitDraft: (id: string, versionId: string) => request<ContentDraft>('POST', `/api/content/drafts/${id}/submit`, { versionId }),
  setDraftStatus: (id: string, status: 'draft' | 'ready_for_review' | 'published') => request<ContentDraft>('PATCH', `/api/content/drafts/${id}`, { status }),
  deleteDraft: (id: string) => request<void>('DELETE', `/api/content/drafts/${id}`),
  /** Downloads the approved version. The API refuses anything that is not approved. */
  exportDraft: async (draft: ContentDraft, format: 'md' | 'txt' = 'md') => {
    const res = await send<Response>('GET', `/api/content/drafts/${draft.id}/export${format === 'txt' ? '?format=txt' : ''}`);
    const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? `concept.${format}`;
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  },
  scheduleDraft: (id: string, date: string, platform: Platform) => request<ContentDraft>('POST', `/api/content/drafts/${id}/schedule`, { date, platform }),
  unscheduleDraft: (id: string) => request<ContentDraft>('DELETE', `/api/content/drafts/${id}/schedule`),

  // ---- youtube growth module (uploads only private, after your approval per part) ----
  ytConnection: () => request<YouTubeConnection>('GET', '/api/youtube/connection'),
  ytSignIn: (body: { returnTo: string; upload?: boolean; publish?: boolean }) => request<{ authorizeUrl: string }>('POST', '/api/youtube/oauth/start', body),
  ytSignOut: () => request<YouTubeConnection>('POST', '/api/youtube/oauth/disconnect', {}),
  ytDashboard: (days: YtPeriod) => request<ChannelDashboard>('GET', `/api/youtube/dashboard?days=${days}`),
  ytPackages: () => request<ShortPackage[]>('GET', '/api/youtube/packages'),
  ytMakePackage: (body: { idea?: string; topicId?: string; researchId?: string }) => request<ShortPackage>('POST', '/api/youtube/packages', body),
  ytDeletePackage: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/packages/${encodeURIComponent(id)}`),
  ytUpdateVariant: (id: string, n: number, patch: Partial<Omit<ShortVariant, 'exports'>>) => request<ShortPackage>('PATCH', `/api/youtube/packages/${encodeURIComponent(id)}/variants/${n}`, patch),
  ytExportVariant: (id: string, n: number, assetId: string) => request<{ project: VideoProject; package: ShortPackage }>('POST', `/api/youtube/packages/${encodeURIComponent(id)}/variants/${n}/export`, { assetId }),
  ytRepurposeRuns: () => request<RepurposeRun[]>('GET', '/api/youtube/repurpose'),
  ytRepurpose: (body: { text?: string; fileId?: string; projectId?: string; title?: string; assetId?: string; count: number }) => request<RepurposeRun>('POST', '/api/youtube/repurpose', body),
  ytDeleteRepurpose: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/repurpose/${encodeURIComponent(id)}`),
  ytFragmentProject: (id: string, n: number, assetId?: string) => request<{ project: VideoProject; run: RepurposeRun }>('POST', `/api/youtube/repurpose/${encodeURIComponent(id)}/fragments/${n}/project`, { assetId }),
  ytFragmentCaptions: (id: string, n: number) => request<RepurposeRun>('POST', `/api/youtube/repurpose/${encodeURIComponent(id)}/fragments/${n}/captions`, {}),
  ytFormats: () => request<RecurringFormat[]>('GET', '/api/youtube/formats'),
  ytAddFormat: (body: Pick<RecurringFormat, 'name' | 'kind' | 'weekday' | 'everyWeeks'> & { description?: string }) => request<RecurringFormat>('POST', '/api/youtube/formats', body),
  ytUpdateFormat: (id: string, patch: Partial<Omit<RecurringFormat, 'id' | 'createdAt'>>) => request<RecurringFormat>('PATCH', `/api/youtube/formats/${encodeURIComponent(id)}`, patch),
  ytDeleteFormat: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/formats/${encodeURIComponent(id)}`),
  ytFillFormats: (weeks: number) => request<{ added: PlannedVideoT[] }>('POST', '/api/youtube/formats/fill', { weeks }),
  ytFrequency: () =>
    request<{ goal?: UploadGoal; planned: { long: number; shorts: number }; actual?: { long: number; shorts: number; origin: 'external' | 'demo' }; actualDetail?: string; perWeek: { week: string; long: number; shorts: number }[] }>('GET', '/api/youtube/frequency'),
  ytSetGoal: (goal: UploadGoal) => request<UploadGoal>('POST', '/api/youtube/goal', goal),
  ytExperiments: () => request<Experiment[]>('GET', '/api/youtube/experiments'),
  ytAddExperiment: (body: Pick<Experiment, 'name' | 'hypothesis' | 'change' | 'metric'> & { planIds?: string[] }) => request<Experiment>('POST', '/api/youtube/experiments', body),
  ytUpdateExperiment: (id: string, patch: Partial<Pick<Experiment, 'status' | 'conclusion' | 'planIds'>>) => request<Experiment>('PATCH', `/api/youtube/experiments/${encodeURIComponent(id)}`, patch),
  ytDeleteExperiment: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/experiments/${encodeURIComponent(id)}`),
  ytEvaluate: (planId: string, body: { videoId?: string; notes?: string }) => request<PlannedVideoT>('POST', `/api/youtube/plan/${encodeURIComponent(planId)}/evaluate`, body),
  ytReleases: () => request<YouTubeRelease[]>('GET', '/api/youtube/releases'),
  ytCreateRelease: (body: { packageId: string; variant: number; planId?: string } | { repurposeId: string; fragment: number } | Partial<Pick<YouTubeRelease, 'title' | 'description' | 'tags' | 'isShort' | 'planId'>>) =>
    request<YouTubeRelease>('POST', '/api/youtube/releases', body),
  ytUpdateRelease: (id: string, patch: Partial<Pick<YouTubeRelease, 'title' | 'description' | 'tags' | 'videoAssetId' | 'thumbnailAssetId' | 'thumbnailConcept' | 'isShort'>>) =>
    request<YouTubeRelease>('PATCH', `/api/youtube/releases/${encodeURIComponent(id)}`, patch),
  ytDeleteRelease: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/youtube/releases/${encodeURIComponent(id)}`),
  ytRequestParts: (id: string, parts: ReleasePart[]) => request<YouTubeRelease>('POST', `/api/youtube/releases/${encodeURIComponent(id)}/request`, { parts }),
  ytRequestUpload: (id: string, publishAt?: string) => request<YouTubeRelease>('POST', `/api/youtube/releases/${encodeURIComponent(id)}/upload`, { publishAt }),
  ytRequestPublish: (id: string) => request<YouTubeRelease>('POST', `/api/youtube/releases/${encodeURIComponent(id)}/publish`, {}),
  ytInsight: (videoId: string) => request<VideoInsight>('GET', `/api/youtube/videos/${encodeURIComponent(videoId)}/insight`),
  ytMonetization: () => request<Monetization>('GET', '/api/youtube/monetization'),
  ytWeekly: () => request<WeeklyReport[]>('GET', '/api/youtube/weekly'),
  ytMakeWeekly: () => request<WeeklyReport>('POST', '/api/youtube/weekly', {}),

  // ---- connector setup center ----
  connectors: () => request<Connector[]>('GET', '/api/connectors'),
  testConnector: (id: ConnectorId) => request<Connector>('POST', `/api/connectors/${id}/test`, {}),
  connectorBilling: (id: ConnectorId) => request<{ text: string; checked: boolean }>('GET', `/api/connectors/${id}/billing`),
  connectorSecrets: () => request<SecretCheck>('GET', '/api/connector-secrets'),
  tryConnector: (id: ConnectorId) => request<{ text: string; assetId?: string }>('POST', `/api/connectors/${id}/try`, {}),
  updateConnector: (id: ConnectorId, patch: { enabled?: boolean; dailyLimitUsd?: number }) => request<Connector>('PATCH', `/api/connectors/${id}`, patch),
  connectorSettings: () => request<ConnectorSettings>('GET', '/api/connector-settings'),
  saveConnectorSettings: (patch: { voice?: Partial<VoiceSettings>; images?: ConnectorSettings['images']; eurPerUsd?: number }) => request<ConnectorSettings>('PATCH', '/api/connector-settings', patch),
  connectorVoices: () => request<{ id: string; name: string; detail: string }[]>('GET', '/api/connector-voices'),
  searchStock: (provider: StockItem['provider'], q: string, kind: StockItem['kind']) => request<StockItem[]>('GET', `/api/stock${qs({ provider, q, kind })}`),
  addStock: (body: { provider: StockItem['provider']; id: string; kind: StockItem['kind']; licenceChecked: boolean }) => request<Asset>('POST', '/api/stock', body),
  // ---- youtube studio ----
  youtubeShorts: (input: { text?: string; fileId?: string; projectId?: string; title?: string; count: number }) =>
    request<{ drafts: ContentDraft[]; dropped: number; fixedTimes: number; timestamps: boolean; source: string }>('POST', '/api/youtube/shorts', input),
  youtubeSubtitles: (input: { text?: string; fileId?: string; projectId?: string; title?: string }) =>
    request<{ draft: ContentDraft; cues: number; estimated: boolean; how: 'project' | 'transcript' | 'script' }>('POST', '/api/youtube/subtitles', input),
  youtubeStats: () => request<{ connected: false; detail: string } | { connected: true; stats: ChannelStats }>('GET', '/api/youtube/stats'),
  youtubeAnalyze: () => request<{ text: string; origin: 'model' | 'demo'; model?: string; basedOn: { videos: number; statsOrigin: string; fetchedAt: string } }>('POST', '/api/youtube/stats/analyze'),

  // ---- marketing & social media studios ----
  marketingBrand: () => request<{ sources: ContentSource[]; chars: number; sends: string }>('GET', '/api/marketing/brand'),
  marketingGenerate: (input: { format: ContentFormat; platforms: Platform[]; idea: string; goal?: string; audience?: string; style?: string; count?: number }) =>
    request<{ drafts: ContentDraft[]; failed: { platform?: Platform; error: string }[] }>('POST', '/api/marketing/generate', input),
  marketingRepurpose: (input: { draftId?: string; fileId?: string; targets: { format: ContentFormat; platform?: Platform }[] }) => request<ContentDraft[]>('POST', '/api/marketing/repurpose', input),

  sfRuns: () => request<SfRun[]>('GET', '/api/short-factory'),
  sfRun: (id: string) => request<SfRun>('GET', sf(id)),
  sfConnectors: () => request<SfConnector[]>('GET', '/api/short-factory/connectors'),
  sfCreate: (body: { order: string; language?: SfLanguage; test?: boolean; useVoice?: boolean; pilot?: boolean; pictures?: number; mode?: ProductionMode }) => request<SfRun>('POST', '/api/short-factory', body),
  sfLessons: () => request<SfLessons>('GET', '/api/short-factory/lessons'),
  sfStudy: () => request<SfLessons>('POST', '/api/short-factory/lessons', {}),
  sfStayed: (body: { videoId: string; stayed: number; avgSec?: number }) => request<SfLessons>('POST', '/api/short-factory/stayed', body),
  sfGate: () => request<SfGate>('GET', '/api/short-factory/gate'),
  sfStyle: () => request<StyleBible>('GET', '/api/short-factory/style'),
  sfSaveStyle: (patch: Partial<StyleBible>) => request<StyleBible>('PATCH', '/api/short-factory/style', patch),
  sfResetStyle: () => request<StyleBible>('DELETE', '/api/short-factory/style'),
  sfAnswer: (id: string, answer: string) => request<SfRun>('POST', `${sf(id)}/answer`, { answer }),
  sfAct: (id: string, action: 'start' | 'stop' | 'resume') => request<SfRun>('POST', `${sf(id)}/${action}`, {}),
  sfRedoAll: (id: string, note?: string, costOk?: boolean) => request<SfRun>('POST', `${sf(id)}/redo`, { note, costOk }),
  sfDelete: (id: string) => request<{ deleted: boolean }>('DELETE', sf(id)),
  sfRedo: (id: string, sid: string, body: { part: SfPart; scene?: number; note?: string; line?: string; costOk?: boolean }) => request<SfRun>('POST', `${sf(id, sid)}/redo`, body),
  sfChoose: (id: string, sid: string, body: SfPick) => request<SfRun>('POST', `${sf(id, sid)}/choose`, body),
  sfConfirm: (id: string, sid: string, point: SfConfirm, on: boolean) => request<SfRun>('POST', `${sf(id, sid)}/confirm`, { point, on }),
  sfVariants: (id: string, sid: string, body: { scene: number; count: number; costOk?: boolean }) => request<Asset[]>('POST', `${sf(id, sid)}/variants`, body),
  sfPicture: (id: string, sid: string, scene: number, assetId: string | null) => request<SfRun>('POST', `${sf(id, sid)}/picture`, { scene, assetId }),
  sfMusic: (id: string, sid: string, assetId: string | null) => request<SfRun>('POST', `${sf(id, sid)}/music`, { assetId }),
  sfToYouTube: (id: string, sid: string) => request<SfRun>('POST', `${sf(id, sid)}/youtube`, {}),
  sfReview: (id: string, sid: string, decision: SfShort['review']) => request<SfRun>('POST', `${sf(id, sid)}/review`, { decision }),
  sfClaim: (id: string, sid: string, client: string) => request<SfShort>('POST', `${sf(id, sid)}/claim`, { client }),
  sfFrames: (id: string, sid: string, by: { version: number; client: string; scene: number }, pictures: Blob) => send<{ frames: number }>('POST', `${sf(id, sid)}/frames${qs(by)}`, pictures, 'application/octet-stream'),
  sfRender: (id: string, sid: string, by: { version: number; client: string }, layers: SfLayer[]) => request<SfRun>('POST', `${sf(id, sid)}/render${qs(by)}`, { layers }),

  // ---- wake words ----
  wake: () => request<{ available: boolean; background: WakeBackground }>('GET', '/api/wake'),
  wakeNext: (after: number) => request<{ events: WakeEvent[]; background: WakeBackground }>('GET', `/api/wake/next${qs({ after })}`),
  wakeBackground: (on: boolean, sensitivity?: string, clapsOnly?: boolean, fullscreen?: boolean) => request<WakeBackground>('POST', '/api/wake/background', { on, sensitivity, clapsOnly, fullscreen }),
  wakeGreet: () => request<{ played: boolean }>('POST', '/api/wake/greet', {}),
  wakePrepare: () => request<{ ready: true }>('POST', '/api/wake/prepare', {}),
  wakeHear: (wav: Blob, question: boolean, clapped = false) => send<Heard>('POST', `/api/wake/hear${qs({ question: question ? 1 : undefined, clapped: clapped ? 1 : undefined })}`, wav, 'application/octet-stream'),
  wakeOpen: () => request<{ opened: boolean }>('POST', '/api/wake/open', {}),
  // ---- Screen Copilot ----
  screen: () => request<ScreenOverview>('GET', '/api/screen'),
  screenMarket: () => request<ScreenMarket>('GET', '/api/screen/market'),
  screenStart: (s: { mode: ScreenMode; app?: string; minutes: number | null; confirmUnlimited?: boolean }) => request<ScreenSession>('POST', '/api/screen/sessions', s),
  screenRead: (id: string, png: Blob, replaces?: string) => send<ScreenRead>('POST', `/api/screen/sessions/${id}/read${qs({ replaces })}`, png, 'application/octet-stream'),
  screenPause: (id: string, paused: boolean) => request<ScreenSession>('POST', `/api/screen/sessions/${id}/pause`, { paused }),
  screenStop: (id: string, reason?: string) => request<ScreenSession>('POST', `/api/screen/sessions/${id}/stop`, { reason }),
  screenAsk: (q: { sessionId: string; imageId: string; question: string; style: ScreenStyle; consent: 'clean' | 'once' }) => request<ScreenAnswer>('POST', '/api/screen/ask', q),
  screenKeep: (id: string, imageId: string, hours: number) => request<ScreenSession>('POST', `/api/screen/sessions/${id}/keep`, { imageId, hours }),
  screenPicture: async (id: string) => {
    const url = URL.createObjectURL(await (await send<Response>('GET', `/api/screen/sessions/${id}/picture`)).blob());
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
  screenForget: (id: string) => request<ScreenSession>('DELETE', `/api/screen/sessions/${id}/picture`),
  screenDelete: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/screen/sessions/${id}`),

  videoProvider: () => request<{ id: string; demo: boolean; external: boolean; supports: VideoOperation[]; check: ProviderCheck }>('GET', '/api/video/provider'),
  videoAssets: () => request<VideoAsset[]>('GET', '/api/video/assets'),
  uploadVideo: (file: File, meta: { duration?: number; width?: number; height?: number }) =>
    send<VideoAsset>('POST', `/api/video/assets${qs({ name: file.name, type: file.type || 'video/mp4', duration: meta.duration, width: meta.width, height: meta.height })}`, file, 'application/octet-stream'),
  deleteVideoAsset: (id: string) => request<void>('DELETE', `/api/video/assets/${id}`),
  /** Address the browser can play or show. With an API token the file is fetched first (a <video> tag cannot send the token). */
  videoAssetUrl: async (id: string): Promise<string> => {
    const url = `/api/video/assets/${id}?inline=1`;
    if (!sessionStorage.getItem(TOKEN_KEY)) return url;
    const res = await send<Response>('GET', url);
    return URL.createObjectURL(await res.blob());
  },
  uploadAssetFile: (id: string, file: File) =>
    send<Asset>('POST', `/api/assets/${encodeURIComponent(id)}/file${qs({ name: file.name, type: file.type || 'application/octet-stream' })}`, file, 'application/octet-stream'),
  assetFileUrl: async (id: string): Promise<string> => {
    const url = `/api/assets/${encodeURIComponent(id)}/file?inline=1`;
    if (!sessionStorage.getItem(TOKEN_KEY)) return url;
    const res = await send<Response>('GET', url);
    return URL.createObjectURL(await res.blob());
  },
  downloadAssetFile: async (asset: Asset) => {
    const res = await send<Response>('GET', `/api/assets/${encodeURIComponent(asset.id)}/file`);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: asset.file?.name ?? asset.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  downloadVideoAsset: async (asset: Pick<VideoAsset, 'id' | 'name'>) => {
    const res = await send<Response>('GET', `/api/video/assets/${asset.id}`);
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: asset.name });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  videoProjects: () => request<VideoProject[]>('GET', '/api/video/projects'),
  createVideoProject: (assetId: string, title?: string) => request<VideoProject>('POST', '/api/video/projects', { assetId, title }),
  updateVideoProject: (id: string, patch: Partial<Omit<VideoProject, 'thumbnailAt'>> & { thumbnailAt?: number | null }) =>
    request<VideoProject>('PATCH', `/api/video/projects/${id}`, patch),
  deleteVideoProject: (id: string) => request<void>('DELETE', `/api/video/projects/${id}`),
  videoJobs: () => request<VideoJob[]>('GET', '/api/video/jobs'),
  createVideoJob: (input: { kind: 'edit' | 'thumbnail' | 'generate'; projectId?: string; prompt?: string; durationSec?: number; layers?: RenderLayer[]; designWidth?: number }) =>
    request<VideoJob>('POST', '/api/video/jobs', input),
  /** A text layer or subtitle line drawn in the browser (PNG). */
  uploadVideoLayer: (png: Blob) => send<{ sha256: string }>('POST', '/api/video/layers', png, 'application/octet-stream'),
  requestVideoJob: (id: string) => request<VideoJob>('POST', `/api/video/jobs/${id}/request`, {}),
  cancelVideoJob: (id: string) => request<VideoJob>('POST', `/api/video/jobs/${id}/cancel`, {}),
  setVideoStage: (id: string, action: 'review' | 'approve' | 'reopen' | 'ready' | 'not_ready') => request<VideoProject>('POST', `/api/video/projects/${id}/stage`, { action }),
  deleteVideoJob: (id: string) => request<void>('DELETE', `/api/video/jobs/${id}`),

  changes: () => request<ChangeSet[]>('GET', '/api/code/changes'),
  requestPullRequest: (id: string, branch: string, base = 'main', confirmRemovals = false) => request<ChangeSet>('POST', `/api/code/changes/${id}/request`, { branch, base, confirmRemovals }),
  graphifyOAuth: () => request<GraphifyOAuthStatus>('GET', '/api/graphify/oauth'),
  startGraphifyOAuth: (returnTo: string) => request<{ authorizeUrl: string }>('POST', '/api/graphify/oauth/start', { returnTo }),
  disconnectGraphify: () => request<{ connected: boolean }>('POST', '/api/graphify/oauth/disconnect', {}),
  codeOverview: () => request<RepoOverview>('GET', '/api/code/overview'),
  // Trading Lab: analysis, education and paper trading only. No orders, no broker, no money.
  tradingAccount: () => request<PaperAccount & { isDefault: boolean }>('GET', '/api/trading/account'),
  setTradingAccount: (a: Pick<PaperAccount, 'startingCapital' | 'currency' | 'maxRiskPct'>) => request<PaperAccount>('PATCH', '/api/trading/account', a),
  trades: () => request<TradeWithMetrics[]>('GET', '/api/trading/trades'),
  createTrade: (t: unknown) => request<TradeWithMetrics>('POST', '/api/trading/trades', t),
  updateTrade: (id: string, patch: unknown) => request<TradeWithMetrics>('PATCH', `/api/trading/trades/${id}`, patch),
  closeTrade: (id: string, c: { exitPrice: number; fees?: number }) => request<TradeWithMetrics>('POST', `/api/trading/trades/${id}/close`, c),
  deleteTrade: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/trades/${id}`),
  tradingEvaluation: (kind: TradeKind | 'all') => request<TradingEvaluation>('GET', `/api/trading/evaluation?kind=${kind}`),
  tradingAnalyses: () => request<TradingAnalysis[]>('GET', '/api/trading/analyses'),
  analyzeTrading: (a: { kind: AnalysisKind; subject: string; userData?: string; question?: string; tradeKind?: TradeKind | 'all' }) => request<TradingAnalysis>('POST', '/api/trading/analyses', a),
  deleteTradingAnalysis: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/analyses/${id}`),
  tradingGuard: () =>
    request<{ policy: RiskPolicy; kill: KillSwitch; market: { configured: boolean; id: string; label: string; check: ProviderCheck }; riskAlerts: RiskAlert[]; lossToday: number; lossThisWeek?: number; tradesToday?: number; liveTrading?: false }>('GET', '/api/trading/guard'),
  setRiskPolicy: (p: Omit<RiskPolicy, 'updatedAt' | 'maxPositionAmount' | 'dailyLossLimit' | 'weeklyLossLimit' | 'maxTradesPerDay' | 'tradingHours'> & { maxPositionAmount?: number | null; dailyLossLimit?: number | null; weeklyLossLimit?: number | null; maxTradesPerDay?: number | null; tradingHours?: RiskPolicy['tradingHours'] | null }) => request<RiskPolicy>('PATCH', '/api/trading/policy', p),
  setKillSwitch: (body: { on: boolean; reason?: string; confirm?: string }) => request<KillSwitch>('POST', '/api/trading/kill', body),
  riskCheck: (t: { instrument: string; direction: 'long' | 'short'; entryPrice: number; quantity: number; stopPrice?: number }) => request<RiskCheck>('POST', '/api/trading/risk-check', t),
  quote: (symbol: string) => request<MarketQuoteView>('GET', `/api/trading/quote${qs({ symbol })}`),
  priceAlerts: () => request<PriceAlert[]>('GET', '/api/trading/alerts'),
  createPriceAlert: (a: { instrument: string; kind: AlertKind; price: number; note?: string }) => request<PriceAlert>('POST', '/api/trading/alerts', a),
  checkPriceAlerts: () => request<{ checked: number; triggered: PriceAlert[]; errors: string[] }>('POST', '/api/trading/alerts/check', {}),
  dismissPriceAlert: (id: string) => request<PriceAlert>('POST', `/api/trading/alerts/${id}/dismiss`, {}),
  deletePriceAlert: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/alerts/${id}`),
  tradingReport: () => request<TradingDailyReport>('GET', '/api/trading/report'),
  tradingBacktest: (o: { strategy?: string; from?: string; to?: string; kind?: 'paper' | 'past' | 'all' }) => request<BacktestResult>('GET', `/api/trading/backtest${qs(o)}`),
  watchlist: () => request<WatchItem[]>('GET', '/api/trading/watchlist'),
  addWatch: (w: { symbol: string; note?: string }) => request<WatchItem>('POST', '/api/trading/watchlist', w),
  removeWatch: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/watchlist/${id}`),
  watchQuotes: () => request<{ configured: boolean; source: string; items: { symbol: string; quote?: MarketQuoteView; error?: string }[] }>('POST', '/api/trading/watchlist/quotes', {}),
  // The trading bot: reads prices and practises with virtual money.
  killSwitch: () => request<KillSwitch>('GET', '/api/trading/kill'),
  tradingBot: () => request<TradingBotOverview>('GET', '/api/trading/bot'),
  runBotTick: () => request<{ ran: boolean; reason?: string }>('POST', '/api/trading/bot/tick', {}),
  setBotSource: (on: boolean) => request<unknown>('POST', '/api/trading/bot/source', { on }),
  setBotMonitor: (m: { on: boolean; night?: boolean }) => request<unknown>('POST', '/api/trading/bot/monitor', m),
  setBotStop: (s: { scope: StopScope; target: string; on: boolean; reason?: string; confirm?: string }) => request<TradingStop[]>('POST', '/api/trading/bot/stop', s),
  botSignals: () => request<TradeSignal[]>('GET', '/api/trading/bot/signals'),
  botTrades: () => request<BotTrade[]>('GET', '/api/trading/bot/trades'),
  closeBotTrade: (id: string) => request<BotTrade>('POST', `/api/trading/bot/trades/${id}/close`, {}),
  botAgents: () => request<TradingAgentView[]>('GET', '/api/trading/bot/agents'),
  botReport: (period: BotReport['period']) => request<BotReport>('GET', `/api/trading/bot/report${qs({ period })}`),
  createBotAccount: (a: Pick<BotAccount, 'name'> & Partial<Pick<BotAccount, 'startingCapital' | 'broker' | 'currency' | 'feePct' | 'slippagePct' | 'instruments'>>) => request<BotAccount>('POST', '/api/trading/bot/accounts', a),
  updateBotAccount: (id: string, p: Partial<Pick<BotAccount, 'mode' | 'startingCapital' | 'approvalRequired' | 'feePct' | 'slippagePct' | 'instruments'>> & { hours?: BotAccount['hours'] | null; limits?: Partial<BotLimits> }) => request<{ account: BotAccount; approvals: string[] }>('PATCH', `/api/trading/bot/accounts/${id}`, p),
  deleteBotAccount: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/bot/accounts/${id}`),
  botStrategies: () => request<StrategyView[]>('GET', '/api/trading/bot/strategies'),
  botIct: () => request<IctView>('GET', '/api/trading/bot/ict'),
  runBotBacktest: (id: string, o: { accountId?: string; timeframe?: number }) => request<StrategyBacktest>('POST', `/api/trading/bot/strategies/${id}/backtest`, o),
  setBotStrategy: (id: string, o: { accountId: string; on: boolean }) => request<{ approvalId?: string }>('POST', `/api/trading/bot/strategies/${id}/active`, o),
  addBotEvent: (e: { title: string; at: string; hoursAround: number }) => request<RiskEvent>('POST', '/api/trading/bot/events', e),
  removeBotEvent: (id: string) => request<{ deleted: boolean }>('DELETE', `/api/trading/bot/events/${id}`),
  readBotNotices: () => request<{ read: number }>('POST', '/api/trading/bot/notices/read', {}),
  tradingLog: (limit = 100) => request<TradingLogEntry[]>('GET', `/api/trading/log${qs({ limit })}`),
  changeChecks: (id: string) => request<ChangeChecks>('GET', `/api/code/changes/${id}/checks`),
  deleteChange: (id: string) => request<void>('DELETE', `/api/code/changes/${id}`),
  readRepoFile: (path: string) => request<ToolResult<{ path: string; content: string; sha?: string }>>('POST', '/api/tools/github.read', { input: { path }, rationale: 'Huidige inhoud laden in de Code Lab' }),

  morningReport: () => request<MorningReport>('GET', '/api/night-shift/report'),
  automations: () => request<{ automations: AutomationDefinition[]; runs: AutomationRun[]; scheduler: SchedulerState }>('GET', '/api/automations'),
  stopAllAutomations: () => request<SchedulerState>('POST', '/api/automations/stop-all', {}),
  setScheduler: (enabled: boolean) => request<SchedulerState>('POST', '/api/automations/scheduler', { enabled }),
  decideAutomationDraft: (runId: string, draftId: string, keep: boolean) => request<AutomationDraftRef>('POST', `/api/automations/runs/${runId}/drafts/${draftId}`, { keep }),
  runAutomation: (id: string) => request<AutomationRun>('POST', `/api/automations/${id}/run`, {}),
  setAutomationSettings: (id: string, settings: { topics: string[] }) => request<AutomationDefinition>('PATCH', `/api/automations/${encodeURIComponent(id)}/settings`, settings),
  disableAgentAutomations: (agentId: string) => request<AutomationDefinition[]>('POST', `/api/automations/agent/${encodeURIComponent(agentId)}/disable`, {}),
  setAutomationEnabled: (id: string, enabled: boolean) => request<AutomationDefinition>('POST', `/api/automations/${id}/enabled`, { enabled }),

  /** Reads one text aloud with your ElevenLabs voice; asks for the costs first. */
  say: (text: string, language: 'nl' | 'en', okUsd?: number) => request<{ audio: string }>('POST', '/api/voice/say', { text, language }, okUsd ? { 'x-cost-ok': String(okUsd) } : {}, !!okUsd),
  /** One short answer to an ordinary question. okUsd: the amount you agreed to when you switched Jarvis on. */
  chat: (text: string, language: 'nl' | 'en', history: { you: string; jarvis: string }[], okUsd: number) =>
    request<{ reply: string; origin: 'model' | 'demo' }>('POST', '/api/voice/chat', { text, language, history }, { 'x-cost-ok': String(okUsd) }, true),
  voiceTurns: () => request<VoiceTurn[]>('GET', '/api/voice/turns'),
  saveVoiceTurn: (t: Omit<VoiceTurn, 'id' | 'at'>) => request<VoiceTurn>('POST', '/api/voice/turns', t),
  clearVoiceTurns: () => request<{ deleted: number }>('DELETE', '/api/voice/turns'),

  exportUrl: '/api/export',
  wipeAll: () => request<{ deleted: boolean; notes?: string[] }>('DELETE', '/api/data?confirm=DELETE-ALL'),
};

/** A price from the read-only market-data source, always with its source and time. */
export interface MarketQuoteView {
  symbol: string;
  price: number;
  currency?: string;
  asOf: string;
  source: string;
  delayed: boolean;
  origin: 'external' | 'demo';
  fetchedAt: string;
}

export type WeekTaskInput = Omit<WeekTask, 'id' | 'order'>;
