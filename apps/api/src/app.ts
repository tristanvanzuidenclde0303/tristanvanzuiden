import { CostLog } from './services/costLog';
import { channelLookReport, channelReport, checkShortsReport, costsReport, nextShortReport } from './services/reports';
import { CostPlanner } from './services/costPlan';
import { TradingGuard } from './services/tradingGuard';
import { TradingBot } from './trading/bot';
import { ResearchService } from './services/research';
import { AssetService } from './services/assets';
import { YouTubePlanService } from './services/youtubePlan';
import { YouTubeService } from './services/youtube';
import { YouTubeChannelService } from './services/youtubeChannel';
import { YouTubeFactoryService } from './services/youtubeFactory';
import { SHORT_FACTORY, ShortFactoryService } from './services/shortFactory';
import { RELEASES, YouTubeReleaseService } from './services/youtubeReleases';
import { YouTubeGrowthService } from './services/youtubeGrowth';
import { ConnectorService } from './services/connectors';
import { LibraryService } from './services/library';
import { FolderSyncService } from './services/folders';
import { MeteredModelProvider, UsageService } from './services/usage';
import { JobService } from './services/jobs';
import { AgentPause } from './services/agentPause';
import { notifyMac } from './services/notifyMac';
import { CompanyService } from './services/company';
import { CalendarService, calendarFeedsFromEnv } from './services/calendar';
import { WeekPlanningService } from './services/weekPlanning';
import { WorkService } from './services/work';
import { TradingService } from './services/trading';
import { ALL_TOOLS, AgentRegistry, ToolRegistry, createInsights, type ReportsPort, type ToolDeps } from '@sbos/agent-core';
import { CommandService } from './services/commands';
import { VideoService } from './services/video';
import { ScreenCopilot } from './services/screenCopilot';
import { homedir, platform } from 'node:os';
import { join as joinPath } from 'node:path';
import { WakeService, openDashboard } from './services/wake';
import { WakeListener } from './services/wakeListener';
import { MacListenerApp, MacSpeechReader, MacTextReader, type SpeechReader, type TextReader, CartoonRenderer, MacSayVoice, MockYouTubeChannelApi, OAuthYouTubeApi, FreeMarketData, SwitchableMarketData, createMarketData, createProviders, seconds as isoSeconds, type CartoonEngine, type Env, type GraphifyOAuth, type MarketDataProvider, type Providers, type VoiceProvider, type YouTubeChannelApi, type YouTubeOAuth } from '@sbos/providers';
import { SkillLibrary, type SkillState } from '@sbos/skills';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AppMode, ProviderCheck, SfRun, YouTubeRelease } from '@sbos/types';
import { AutomationService } from './services/automations';
import { seedDemoData } from './services/demoSeed';
import { StatusService, gitHead } from './services/status';
import { CodeLabService } from './services/codelab';
import { GraphifyService } from './services/graphify';
import { BrainStore } from './store/BrainStore';
import { DiskBlobStore, MemoryBlobStore, type BlobStore } from './store/BlobStore';
import { documentAdapters } from './store/documentAdapters';

export interface AppOptions {
  /** Read-only market data; defaults to MARKET_DATA_PROVIDER from env. */
  market?: MarketDataProvider;
  env: Env;
  mode: AppMode;
  dbPath: string;
  /** Reads text in a screen picture; macOS by default. */
  textReader?: TextReader;
  /** Hears words in a short recording; macOS by default. */
  speechReader?: SpeechReader;
  providers?: Partial<Providers>;
  now?: () => Date;
  /** Seed labelled DEMO DATA into an empty database. Only ever allowed in Demo Mode. */
  seedDemo?: boolean;
  /** Local git checkout, used to tell whether the Graphify index is stale. */
  repoDir?: string;
  /** Where uploaded source files are kept. Omitted: in memory (tests). */
  blobDir?: string;
  /** Where videos, renders and thumbnails are kept. Omitted: in memory (tests). */
  videoDir?: string;
  /** Skills made in the app. Shipped skills are read from the repository's skills/ folder. */
  skillsDir?: string;
  /** Override the shipped skills folder (tests). */
  repoSkillsDir?: string;
  /** Graphify's official OAuth sign-in, shared by both modes; tokens live in their own file. */
  graphifyOAuth?: GraphifyOAuth;
  /** Google's official sign-in for YouTube (channel numbers and private uploads); tokens live in their own file. */
  youtubeOAuth?: YouTubeOAuth;
  /** Override the signed-in YouTube API (tests). */
  youtubeApi?: YouTubeChannelApi;
  /** Keep linked folders up to date in the background. Omitted: folders sync only when asked (tests, Demo Mode). */
  folderSync?: { exclude: string[] };
  /** Start the job queue runner (the app; tests call jobs.tick themselves). */
  jobRunner?: boolean;
  /** Override the shipped agents folder (tests). */
  agentsDir?: string;
  /** Override where the calendar feeds come from (tests). */
  calendarFetch?: typeof fetch;
  /** Override the preview voice of the Short Factory; null = no voice (tests). */
  voice?: VoiceProvider | null;
  /** Override the Short Factory's video maker (tests). */
  cartoon?: CartoonEngine;
  /** Override the internet for the voice, picture and stock connectors (tests). */
  connectorFetch?: typeof fetch;
  /** Override the address lookup before a stock download (tests). */
  connectorResolve?: (host: string) => Promise<string[]>;
}

export type App = ReturnType<typeof createApp>;

/** Composition root for one mode: its own database, providers, tools, skills and automations. */
export function createApp(options: AppOptions) {
  const { mode } = options;
  const now = options.now ?? (() => new Date());
  const store = new BrainStore(options.dbPath, now);
  const blobs: BlobStore = options.blobDir ? new DiskBlobStore(options.blobDir) : new MemoryBlobStore();
  store.onOrphanedBlob = (hash) => blobs.delete(hash);
  const maxUploadBytes = Math.max(1, Number(options.env.FILES_MAX_MB ?? 25)) * 1024 * 1024;
  const maxVideoBytes = Math.max(1, Number(options.env.VIDEO_MAX_MB ?? 2048)) * 1024 * 1024;
  const videoBlobs: BlobStore = options.videoDir ? new DiskBlobStore(options.videoDir) : new MemoryBlobStore();
  // Asset Library files: their own folder, so deleting a video never removes an asset (and the other way round).
  const assetBlobs: BlobStore = options.videoDir ? new DiskBlobStore(options.videoDir.replace(/-video$/, '-assets')) : new MemoryBlobStore();
  const assets = new AssetService({ store, blobs: assetBlobs, now });
  const docs = documentAdapters(store);
  const created: Providers = { ...createProviders(options.env, mode, { graphifyOAuth: options.graphifyOAuth }), ...options.providers };
  // Every model call is booked (tokens, estimated cost, agent) and checked against the optional budget.
  const usage = new UsageService({ store, now, env: options.env });
  const providers: Providers = { ...created, model: new MeteredModelProvider(created.model, usage, options.connectorFetch) };
  // Your own channel: the labelled demo channel, or the official API when you signed in with Google.
  const youtubeOAuth = mode === 'live' ? options.youtubeOAuth : undefined;
  const demoChannel = mode === 'demo' ? new MockYouTubeChannelApi(now) : undefined;
  const signedInApi = youtubeOAuth ? new OAuthYouTubeApi(() => youtubeOAuth.accessToken()) : undefined;
  const channelApi = (): YouTubeChannelApi | undefined => options.youtubeApi ?? demoChannel ?? (youtubeOAuth?.status().signedIn ? signedInApi : undefined);
  const video = new VideoService({ store, blobs: videoBlobs, provider: providers.video, approvals: docs.approvals, now, demo: mode === 'demo' });
  const reports: ReportsPort = {
    costs: async () => costsReport(usage.overview(), costLog.list(500), now()),
    channel: async () => {
      const r = await youtube.stats();
      if (!r.connected) throw new Error(r.detail);
      return channelReport(r.stats, now());
    },
    nextShort: async () => nextShortReport(store.listDocuments<SfRun>(SHORT_FACTORY, 500)),
    checkShorts: async () => checkShortsReport(store.listDocuments<SfRun>(SHORT_FACTORY, 500)),
  };
  const deps: ToolDeps = {
    memory: store,
    content: docs.content,
    changes: docs.changes,
    notifications: docs.notifications,
    model: providers.model,
    video: providers.video,
    videoJobs: video,
    graphify: providers.graphify,
    github: providers.github,
    insights: {
      ...createInsights(
        () => store.all(),
        async () => (await docs.approvals.list()).filter((a) => a.status === 'pending').length,
        now,
      ),
      get: async (id) => store.get(id),
    },
    brand: async () => library.brandContext(),
    research: { save: async (r) => research.save(r) },
    market: { quote: (symbol) => tradingGuard.quote(symbol) },
    trading: { describe: (c) => tradingBot.describe(c), apply: (c) => tradingBot.apply(c) },
    youtubeReleases: {
      describePart: (id, part) => youtubeReleases.describePart(id, part),
      approvePart: (id, part, hash) => youtubeReleases.approvePart(id, part, hash),
      describeUpload: (id) => youtubeReleases.describeUpload(id),
      upload: (id, hash) => youtubeReleases.upload(id, hash),
      describePublish: (id) => youtubeReleases.describePublish(id),
      publish: (id, videoId) => youtubeReleases.publish(id, videoId),
    },
    reports,
    now,
  };
  const registry = new ToolRegistry(deps, docs.approvals, docs.logs, () => usage.paused);
  for (const tool of ALL_TOOLS) registry.register(tool);
  const skills = new SkillLibrary({
    repoDir: options.repoSkillsDir,
    localDir: options.skillsDir ?? mkdtempSync(join(tmpdir(), 'sbos-skills-')),
    state: {
      get: (name) => store.getDocument<SkillState & { id: string }>('skill_state', name),
      set: (name, state) => void store.putDocument('skill_state', { id: name, ...state }),
      delete: (name) => void store.deleteDocument('skill_state', name),
    },
  });
  const agents = AgentRegistry.fromDir(options.agentsDir);
  const agentPause = new AgentPause(store);
  const automations = new AutomationService(
    store,
    registry,
    now,
    options.env.AUTOMATIONS_ENABLED === 'true',
    {
      paused: () => usage.paused,
      maxRunsPerDay: () => usage.settings().maxAutomationRunsPerDay,
      agentPaused: (id) => agentPause.isPaused(id),
      costOf: (runId) => usage.totalsForJob(runId).costUsd,
      errorLimit: () => usage.settings().automationErrorLimit,
    },
    {
      reports,
      budgetLevel: () => {
        const u = usage.overview();
        return Math.max(u.dailyLevel, u.weeklyLevel, u.monthlyLevel);
      },
      youtubeStats: () => youtube.stats(),
      youtubeLook: async () => {
        const look = await providers.youtube.look?.();
        return look && channelLookReport(look, now());
      },
      plannedVideos: () => youtubePlan.plan(),
      researchReports: () => research.list(),
      agentTools: (id) => agents.list().find((a) => a.id === id)?.tools,
    },
  );
  if (mode === 'demo' && (options.seedDemo ?? true)) seedDemoData(store, now());
  const localHead = options.repoDir ? gitHead(options.repoDir) : undefined;
  // Signed in with Google counts as connected too, also without an API key; only that sign-in can allow uploads.
  const youtubeCheck = async (): Promise<ProviderCheck> => {
    const api = mode === 'live' ? channelApi() : undefined;
    if (!api) return providers.youtube.check();
    const ch = await api.channel();
    const canUpload = !!options.youtubeApi || !!youtubeOAuth?.status().canUpload;
    return { state: 'connected', id: 'oauth', detail: `Aangemeld met Google — ${ch.title}${canUpload ? '' : ' (alleen lezen)'}`, meta: { channel: ch.title, canUpload } };
  };
  const status = new StatusService({ ...providers, youtube: { check: youtubeCheck } }, mode, now, localHead);
  const graphify = new GraphifyService({ store, graphify: providers.graphify, github: providers.github, localHead, now });
  const codelab = new CodeLabService({ github: providers.github, graphifyOverview: () => graphify.overview() });
  const library = new LibraryService({ store, blobs, model: providers.model, now, demo: mode === 'demo' });
  const youtube = new YouTubeService({
    model: providers.model,
    youtube: providers.youtube,
    channelApi,
    saveDraft: (d) => docs.content.save(d),
    fileText: (id) => library.sourceText(id),
    project: (id) => {
      const p = video.getProject(id);
      return p ? { title: p.title, cues: p.edits.subtitles?.cues ?? [] } : undefined;
    },
    brand: () => library.brandContext(),
    now,
    demo: mode === 'demo',
  });
  const research = new ResearchService({ store, registry, now });
  const youtubePlan = new YouTubePlanService({
    store,
    model: providers.model,
    stats: () => youtube.stats(),
    research: (id) => research.get(id),
    brand: () => library.brandContext(),
    now,
  });
  const youtubeChannel = new YouTubeChannelService({
    api: channelApi,
    publicStats: () => youtube.stats(),
    connection: () => {
      const st = youtubeOAuth?.status();
      return { signedIn: !!st?.signedIn || !!options.youtubeApi, oauthConfigured: !!youtubeOAuth?.configured, canUpload: !!st?.canUpload || !!options.youtubeApi, canPublish: !!st?.canPublish || !!options.youtubeApi, scopes: st?.scopes ?? [], connectedAt: st?.connectedAt };
    },
    apiKeyConfigured: !!(options.env.YOUTUBE_API_KEY && options.env.YOUTUBE_CHANNEL_ID),
    demo: mode === 'demo',
    now,
  });
  const youtubeFactory = new YouTubeFactoryService({
    store,
    model: providers.model,
    stats: () => youtube.stats(),
    research: (id) => research.get(id),
    brand: () => library.brandContext(),
    source: (input) => youtube.source(input),
    video: { createProject: (i) => video.createProject(i), updateProject: (id, p) => video.updateProject(id, p), assetDuration: (id) => video.getAsset(id)?.durationSec },
    now,
  });
  const youtubeReleases: YouTubeReleaseService = new YouTubeReleaseService({
    store,
    now,
    execute: (tool, input, rationale) => registry.execute(tool, input, { rationale }),
    approval: (id) => docs.approvals.get(id),
    reject: (id, note) => registry.reject(id, note),
    api: channelApi,
    canUpload: () => !!options.youtubeApi || !!youtubeOAuth?.status().canUpload,
    canPublish: () => !!options.youtubeApi || !!youtubeOAuth?.status().canPublish,
    asset: (id) => video.getAsset(id),
    filePath: (asset) => {
      const onDisk = videoBlobs.pathOf(asset.sha256);
      if (onDisk) return { path: onDisk };
      const data = videoBlobs.get(asset.sha256);
      if (!data) throw new Error(`De inhoud van "${asset.name}" ontbreekt.`);
      const tmp = join(tmpdir(), `sbos-yt-${asset.sha256.slice(0, 16)}-${Date.now()}`);
      writeFileSync(tmp, data, { mode: 0o600 });
      return { path: tmp, cleanup: () => rmSync(tmp, { force: true }) };
    },
    factory: () => youtubeFactory,
  });
  const engine = options.cartoon ?? new CartoonRenderer({ ffmpeg: options.env.FFMPEG_PATH || undefined, ffprobe: options.env.FFPROBE_PATH || undefined });
  const connectors = new ConnectorService({
    store,
    usage,
    env: options.env,
    model: providers.model,
    engine,
    localVoice: options.voice === null ? undefined : (options.voice ?? new MacSayVoice()),
    assets,
    assetBlobs,
    youtube: { check: () => providers.youtube.check(), hasKey: !!(options.env.YOUTUBE_API_KEY && options.env.YOUTUBE_CHANNEL_ID) },
    youtubeConnection: () => youtubeChannel.connection(),
    now,
    demo: mode === 'demo',
    fetchImpl: options.connectorFetch,
    resolve: options.connectorResolve,
    repoDir: options.repoDir,
  });
  const shortFactory = new ShortFactoryService({
    store,
    model: providers.model,
    usage,
    requestResearch: (question, rationale) => research.request({ question, purpose: 'general', maxSearches: 5, rationale }),
    reports: () => research.list(),
    approval: (id) => docs.approvals.get(id),
    video,
    videoBlobs,
    assets,
    assetBlobs,
    voice: () => connectors.voice(),
    freeVoice: () => connectors.freeVoice(),
    images: () => connectors.images(),
    market: () => {
      const search = providers.youtube.popularShorts?.bind(providers.youtube);
      return mode === 'live' && search && connectors.isOn('youtube-public') ? search : undefined;
    },
    channelShorts: () => {
      const read = providers.youtube.channelShorts?.bind(providers.youtube);
      return mode === 'live' && read && connectors.isOn('youtube-public') ? read : undefined;
    },
    ownVideos: async () => {
      const st = mode === 'live' && connectors.isOn('youtube-public') ? await youtube.stats() : undefined;
      return st?.connected ? st.stats.videos.filter((v) => v.isShort).map(({ id, title, views, likes, comments, publishedAt, duration }) => ({ id, title, views, likes, comments, publishedAt, seconds: isoSeconds(duration) })) : [];
    },
    settings: () => connectors.settings(),
    release: (input) => youtubeReleases.create(input),
    engine,
    uploadReady: () => !!options.youtubeApi || !!youtubeOAuth?.status().canUpload,
    env: options.env,
    now,
    demo: mode === 'demo',
  });
  const youtubeGrowth = new YouTubeGrowthService({
    store,
    model: providers.model,
    api: channelApi,
    publicStats: () => youtube.stats(),
    source: () => (mode === 'demo' ? 'demo' : channelApi() ? 'oauth' : 'api_key'),
    runs: () => store.listDocuments<SfRun>(SHORT_FACTORY, 500),
    releases: () => store.listDocuments<YouTubeRelease>(RELEASES, 500),
    now,
    demo: mode === 'demo',
  });
  const folders = new FolderSyncService({ store, blobs, library, now, maxBytes: maxUploadBytes, exclude: options.folderSync?.exclude ?? [] });
  if (options.folderSync) folders.start();
  const calendar = new CalendarService({ feeds: mode === 'demo' ? [] : calendarFeedsFromEnv(options.env), now, fetchImpl: options.calendarFetch });
  const work = new WorkService({ store, model: providers.model, now, demo: mode === 'demo' });
  const planning = new WeekPlanningService({ store, now, notify: options.jobRunner && mode === 'live' && process.platform === 'darwin' ? notifyMac : undefined });
  if (options.jobRunner) planning.start();
  const trading = new TradingService({ store, model: providers.model, now, demo: mode === 'demo', guard: () => tradingGuard });
  // Free public prices only after you switch them on in Trading Lab.
  const market = new SwitchableMarketData(options.market ?? createMarketData(options.env, mode, now), new FreeMarketData({ now }), () => tradingBot.publicPrices);
  const tradingGuard = new TradingGuard({
    store,
    market,
    now,
    account: () => trading.account(),
    trades: () => trading.trades(),
  });
  const tradingBot: TradingBot = new TradingBot({
    store,
    market,
    guard: () => tradingGuard,
    now,
    demo: mode === 'demo',
    paused: () => usage.paused,
    propose: async (change, why) => {
      const same = (await docs.approvals.list()).find((a) => a.status === 'pending' && a.toolName === 'trading.change' && JSON.stringify(a.input) === JSON.stringify(change));
      if (same) return same.id;
      const r = await registry.execute('trading.change', change, { rationale: why });
      if (r.status !== 'pending_approval') throw new Error(r.status === 'error' ? r.error : 'Het verzoek kon niet worden klaargezet.');
      return r.approvalId;
    },
    withdraw: (id, note) => registry.reject(id, note),
    notify: options.jobRunner && mode === 'live' && process.platform === 'darwin' ? notifyMac : undefined,
  });
  if (options.jobRunner) tradingBot.start();
  const commands = new CommandService({ store, registry, skills, status, approvals: docs.approvals, now, demoMode: mode === 'demo', agentFor: (intent) => agents.forIntent(intent) });
  const costs: CostPlanner = new CostPlanner(() => app);
  const jobs = new JobService({ store, registry, agents, commands, approvals: docs.approvals, usage, now, demoMode: mode === 'demo', agentPause, stepUsd: (tool, input, m) => costs.stepUsd(tool, input, m) });
  if (options.jobRunner) jobs.startRunner();
  const company = new CompanyService({
    agents,
    jobs,
    usage,
    skills,
    tools: () => registry.describe(),
    connections: () => status.get(),
    approvals: () => docs.approvals.list(),
    automations: () => automations.list(),
    entities: () => store.all(),
    now,
    pausedAt: (id) => agentPause.pausedAt(id),
  });

  const screen = new ScreenCopilot({
    store,
    reader: options.textReader ?? new MacTextReader(),
    model: providers.model,
    usage,
    blobs: options.videoDir ? new DiskBlobStore(options.videoDir.replace(/-video$/, '-screen')) : new MemoryBlobStore(),
    now,
    demo: mode === 'demo',
    trading: {
      ict: () => tradingBot.ict(),
      overview: () => tradingBot.overview([]),
      policy: () => tradingGuard.policy(),
      capital: () => trading.account().startingCapital,
      check: (t) => tradingGuard.check(t),
      risks: () => tradingGuard.riskAlerts(),
      strategies: () => tradingBot.strategies().filter((s) => s.activeOn.length).map((s) => s.name),
    },
  });
  const wake = new WakeService(options.speechReader ?? new MacSpeechReader(options.videoDir && options.videoDir.replace(/[^/]+$/, 'listen')), () => usage.paused, options.videoDir ? openDashboard : undefined);
  const wakeListener = new WakeListener({
    hear: (wav, question, clapped) => wake.hear(wav, question, clapped),
    paused: () => usage.paused,
    openDashboard: () => wake.open(),
    app:
      options.videoDir && platform() === 'darwin'
        ? new MacListenerApp(joinPath(homedir(), 'Library/Application Support/SecondBrainOS'), `http://127.0.0.1:${options.env?.API_PORT ?? 8787}`, options.env?.API_TOKEN || undefined)
        : undefined,
    file: options.videoDir && options.videoDir.replace(/[^/]+$/, 'wake-background.json'),
  });
  const costLog = new CostLog({ store, usage, now });

  const app = {
    mode,
    demoMode: mode === 'demo',
    store,
    blobs,
    maxUploadBytes,
    maxVideoBytes,
    videoBlobs,
    video,
    assets,
    assetBlobs,
    uploadTmpDir: options.videoDir ? `${options.videoDir}-uploads` : undefined,
    docs,
    providers,
    status,
    graphify,
    graphifyOAuth: mode === 'live' ? options.graphifyOAuth : undefined,
    env: options.env,
    codelab,
    commands,
    work,
    planning,
    trading,
    library,
    folders,
    calendar,
    usage,
    costs,
    costLog,
    agents,
    jobs,
    company,
    youtube,
    youtubePlan,
    youtubeChannel,
    youtubeFactory,
    youtubeReleases,
    youtubeGrowth,
    connectors,
    shortFactory,
    screen,
    wake,
    wakeListener,
    youtubeOAuth,
    research,
    tradingGuard,
    tradingBot,
    registry,
    skills,
    automations,
    now,
    close() {
      automations.stop();
      folders.stop();
      jobs.stop();
      tradingBot.stop();
      planning.stop();
      video.stop();
      shortFactory.close();
      screen.close();
      wakeListener.close();
      store.close();
    },
  };
  return app;
}
