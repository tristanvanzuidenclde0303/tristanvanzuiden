import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Env, GraphifyOAuth, MarketDataProvider, Providers, YouTubeOAuth } from '@sbos/providers';
import { APP_MODES, type AppMode } from '@sbos/types';
import { createApp, type App } from './app';

export interface RuntimeOptions {
  env: Env;
  /** Directory for live.sqlite, demo.sqlite and mode.json; ':memory:' for tests. */
  dataDir: string;
  now?: () => Date;
  providers?: Partial<Providers>;
  /** Read-only market data (tests); defaults to MARKET_DATA_PROVIDER. */
  market?: MarketDataProvider;
  repoDir?: string;
  /** Override the starting mode (tests). */
  mode?: AppMode;
  seedDemo?: boolean;
  graphifyOAuth?: GraphifyOAuth;
  youtubeOAuth?: YouTubeOAuth;
}

/**
 * Holds the app for the current mode. Each mode has its own database file,
 * so demo records can never appear in Live Mode.
 */
export class Runtime {
  private current: App;

  constructor(private readonly options: RuntimeOptions) {
    this.current = this.build(options.mode ?? this.initialMode());
  }

  get app(): App {
    return this.current;
  }

  get graphifyOAuth(): GraphifyOAuth | undefined {
    return this.options.graphifyOAuth;
  }

  get youtubeOAuth(): YouTubeOAuth | undefined {
    return this.options.youtubeOAuth;
  }

  get mode(): AppMode {
    return this.current.mode;
  }

  /** Closes the current mode's database and opens the other one. */
  switchMode(mode: AppMode): App {
    if (!APP_MODES.includes(mode)) throw new Error(`Onbekende modus: ${mode}`);
    if (mode === this.current.mode) return this.current;
    this.current.close();
    this.current = this.build(mode);
    // Each mode keeps its own scheduler setting.
    if (this.current.automations.wanted) this.current.automations.start();
    this.persist(mode);
    return this.current;
  }

  dbPath(mode: AppMode): string {
    return this.options.dataDir === ':memory:' ? ':memory:' : join(this.options.dataDir, `${mode}.sqlite`);
  }

  close(): void {
    this.current.close();
  }

  private build(mode: AppMode): App {
    return createApp({
      env: this.options.env,
      mode,
      dbPath: this.dbPath(mode),
      blobDir: this.options.dataDir === ':memory:' ? undefined : join(this.options.dataDir, `${mode}-files`),
      videoDir: this.options.dataDir === ':memory:' ? undefined : join(this.options.dataDir, `${mode}-video`),
      skillsDir: this.options.dataDir === ':memory:' ? undefined : join(this.options.dataDir, `${mode}-skills`),
      now: this.options.now,
      providers: this.options.providers,
      market: this.options.market,
      repoDir: this.options.repoDir,
      seedDemo: this.options.seedDemo,
      graphifyOAuth: this.options.graphifyOAuth,
      youtubeOAuth: this.options.youtubeOAuth,
      // Linked folders are only walked for your real data, never in Demo Mode or tests.
      jobRunner: this.options.dataDir !== ':memory:',
      folderSync: mode === 'live' && this.options.dataDir !== ':memory:' ? { exclude: [this.options.dataDir, ...(this.options.repoDir ? [this.options.repoDir] : [])] } : undefined,
    });
  }

  /** Last choice made in the dashboard, else APP_MODE, else Live. */
  private initialMode(): AppMode {
    const saved = this.readPersisted();
    if (saved) return saved;
    const env = this.options.env.APP_MODE ?? (this.options.env.DEMO_MODE === 'true' ? 'demo' : 'live');
    return APP_MODES.includes(env as AppMode) ? (env as AppMode) : 'live';
  }

  private modeFile(): string | undefined {
    return this.options.dataDir === ':memory:' ? undefined : join(this.options.dataDir, 'mode.json');
  }

  private readPersisted(): AppMode | undefined {
    const file = this.modeFile();
    if (!file || !existsSync(file)) return undefined;
    try {
      const mode = (JSON.parse(readFileSync(file, 'utf8')) as { mode?: string }).mode;
      return APP_MODES.includes(mode as AppMode) ? (mode as AppMode) : undefined;
    } catch {
      return undefined;
    }
  }

  private persist(mode: AppMode): void {
    const file = this.modeFile();
    if (file) writeFileSync(file, JSON.stringify({ mode }) + '\n');
  }
}
