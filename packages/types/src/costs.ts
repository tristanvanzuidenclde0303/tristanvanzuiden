import type { AgentId } from './company';

/** Costs before an action starts, how careful the app is with money, and the log of what every task cost. */

/** How money may be used. "free" and "budget" are the safe starting points; "full" is a choice you make yourself. */
export const PRODUCTION_MODES = ['free', 'budget', 'full'] as const;
export type ProductionMode = (typeof PRODUCTION_MODES)[number];
export const PRODUCTION_MODE_LABELS: Record<ProductionMode, { name: string; detail: string }> = {
  free: { name: 'Gratis modus', detail: 'Gratis bronnen, tekeningen en stem. Alleen het schrijven loopt via het goedkoopste taalmodel en kost hooguit centen.' },
  budget: { name: 'Budgetmodus', detail: 'Nooit het duurste model, hooguit één Short per opdracht, hooguit drie AI-beelden en geen AI-video.' },
  full: { name: 'Volledige productie', detail: 'Alle diensten die jij hebt aangezet, tot drie Shorts per opdracht. Pas na jouw goedkeuring van de kosten.' },
};

export interface CostLine {
  label: string;
  /** US dollars, lowest and highest expected. */
  low: number;
  high: number;
}

/** What one action is expected to cost, shown before it starts. Amounts are US dollars; the dashboard shows euros. */
export interface CostPlan {
  action: string;
  agents: AgentId[];
  /** The same agents by the name you know them by. */
  agentNames: string[];
  connectors: string[];
  tokens: [low: number, high: number];
  images: number;
  audioSec: number;
  videoSec: number;
  lines: CostLine[];
  low: number;
  high: number;
  /** Set when a price is not known: then the action may not start. */
  unknown?: string;
  taskLimit?: number;
  dayLeft?: number;
  weekLeft?: number;
  monthLeft?: number;
  eurPerUsd: number;
  mode: ProductionMode;
  /** The highest estimate is above the limit per task. */
  overLimit: boolean;
  /** It cannot start at all: even the lowest estimate no longer fits your budget. */
  blocked?: string;
  /** The same action in a cheaper mode, when that is really cheaper. */
  cheaper?: { mode: ProductionMode; low: number; high: number };
  warnings: string[];
}

export const COST_UNKNOWN = 'De kosten van deze connector zijn onbekend. De taak is gepauzeerd totdat de kosten bekend zijn of de connector wordt uitgeschakeld.';

export const COST_LOG_STATUS = { waiting: 'wacht', running: 'bezig', done: 'klaar', paused: 'gepauzeerd', stopped: 'gestopt', failed: 'mislukt' } as const;
export type CostLogStatus = keyof typeof COST_LOG_STATUS;

/** One task in the cost log. Holds no keys, tokens or payment details. */
export interface CostLogEntry {
  /** Same id as the job, the Short Factory order or the action, so every booking can be found. */
  id: string;
  at: string;
  action: string;
  agents: AgentId[];
  connectors: string[];
  mode?: ProductionMode;
  images: number;
  audioSec: number;
  videoSec: number;
  /** What was expected; empty when the task started by itself on a schedule. */
  lowUsd?: number;
  highUsd?: number;
  status: CostLogStatus;
  /** Why it stopped or failed. */
  reason?: string;
  /** The jobs that belong to this task. */
  parts?: string[];
  /** How you agreed to the costs. */
  approval: string;
  /** Cheaper routes that were taken. */
  fallbacks: string[];
}
export interface CostLogRow extends CostLogEntry {
  models: string[];
  inputTokens: number;
  outputTokens: number;
  actualUsd?: number;
}

interface ActionRoute {
  key: string;
  method: 'POST' | 'PATCH' | 'DELETE';
  path: string;
}
const post = (key: string, path: string): ActionRoute => ({ key, method: 'POST', path });

/** Every request that can cost money. The API works out the costs first and only starts after your yes. */
export const PAID_ACTIONS = [
  post('library.ask', '/api/library/ask'),
  post('library.summarize', '/api/library/:id/summarize'),
  post('work.proposal', '/api/work/proposals'),
  post('command.start', '/api/command/runs/:id/start'),
  post('command.start', '/api/command/runs/:id/execute'),
  post('tool.run', '/api/tools/:name'),
  post('approval', '/api/approvals/:id/approve'),
  post('content.version', '/api/content/drafts/:id/versions'),
  post('marketing.generate', '/api/marketing/generate'),
  post('marketing.repurpose', '/api/marketing/repurpose'),
  post('youtube.topics', '/api/youtube/topics'),
  post('youtube.thumbnails', '/api/youtube/plan/:id/thumbnails'),
  post('youtube.shorts', '/api/youtube/shorts'),
  post('youtube.analyze', '/api/youtube/stats/analyze'),
  post('youtube.package', '/api/youtube/packages'),
  post('youtube.repurpose', '/api/youtube/repurpose'),
  post('youtube.captions', '/api/youtube/repurpose/:id/fragments/:n/captions'),
  post('youtube.weekly', '/api/youtube/weekly'),
  post('trading.analyze', '/api/trading/analyses'),
  post('job.create', '/api/jobs'),
  post('job.fromRun', '/api/jobs/from-run/:runId'),
  post('job.start', '/api/jobs/:id/start'),
  post('job.start', '/api/jobs/:id/resume'),
  post('automation.run', '/api/automations/:id/run'),
  post('automation.enable', '/api/automations/:id/enabled'),
  post('short.resume', '/api/short-factory/:id/resume'),
  post('short.redoAll', '/api/short-factory/:id/redo'),
  post('short.redo', '/api/short-factory/:id/shorts/:sid/redo'),
  post('short.choose', '/api/short-factory/:id/shorts/:sid/choose'),
  post('short.variants', '/api/short-factory/:id/shorts/:sid/variants'),
  post('connector.try', '/api/connectors/:id/try'),
  post('screen.ask', '/api/screen/ask'),
  post('voice.say', '/api/voice/say'),
  post('voice.chat', '/api/voice/chat'),
] as const;

/** Free work that is still written down in the cost log, as €0,00. */
export const FREE_TASKS = [
  { ...post('free.render', '/api/short-factory/:id/shorts/:sid/render'), label: 'Montage van een Short (FFmpeg)', connector: 'FFmpeg' },
  { ...post('free.music', '/api/short-factory/:id/shorts/:sid/music'), label: 'Muziek onder een Short zetten', connector: 'FFmpeg' },
  { ...post('free.subtitles', '/api/youtube/subtitles'), label: 'Ondertitels maken op deze computer', connector: 'Deze computer' },
  { ...post('free.screen', '/api/screen/sessions/:id/read'), label: 'Schermbeeld lezen op deze Mac', connector: 'Deze computer' },
  { ...post('free.stock', '/api/stock'), label: 'Vrij beeld of geluid bewaren', connector: 'Stockmateriaal' },
  { ...post('free.test', '/api/connectors/:id/test'), label: 'Verbinding testen', connector: 'Connector' },
  { ...post('free.sync', '/api/folders/:id/sync'), label: 'Map bijwerken', connector: 'Deze computer' },
] as const;

/** Small technical requests that belong to an action you already saw. */
const INTERNAL = [/^\/api\/wake\//, /^\/api\/screen\/sessions\/[^/]+\/(pause|stop)$/, /\/frames$/, /\/claim$/, /\/render$/, /^\/api\/video\/assets/, /^\/api\/voice\/turns$/, /^\/api\/command\/plan$/, /^\/api\/mode$/, /^\/api\/costs\/pause$/];

const patterns = new Map<string, RegExp>();
export const pathMatches = (path: string, url: string): boolean => {
  let re = patterns.get(path);
  if (!re) patterns.set(path, (re = new RegExp(`^${path.replace(/:[A-Za-z]+/g, '[^/]+')}$`)));
  return re.test(url);
};

/** paid = the API may ask first; free = starts at once and is shown as €0,00; silent = part of something else. */
export function costKind(method: string, url: string): 'paid' | 'free' | 'silent' {
  const path = url.split('?')[0];
  if (method === 'GET' || method === 'HEAD') return 'silent';
  if (PAID_ACTIONS.some((a) => a.method === method && pathMatches(a.path, path))) return 'paid';
  return INTERNAL.some((r) => r.test(path)) ? 'silent' : 'free';
}

export const EUR_PER_USD = 0.934;

/** The safe starting limits, in euros. They are never raised by the app itself. */
export const STANDARD_LIMITS_EUR = { task: 5, day: 20, week: 75, month: 200 } as const;
export const STANDARD_LIMITS = { maxStepsPerJob: 12, maxRetries: 3, maxParallelAgents: 3, maxShortsPerOrder: 3, maxTokensPerJob: 400_000 } as const;
