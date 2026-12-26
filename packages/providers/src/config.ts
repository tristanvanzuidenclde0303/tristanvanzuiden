import type { AppMode } from '@sbos/types';
import { AnthropicModelProvider } from './model/AnthropicModelProvider';
import { MockModelProvider } from './model/MockModelProvider';
import type { ModelProvider } from './model/ModelProvider';
import { MockVideoProvider } from './video/MockVideoProvider';
import type { VideoProvider } from './video/VideoProvider';
import { VIDEO_ADAPTERS } from './video/adapters';
import { McpGraphifyClient, type GraphifyTokenSource } from './graphify/McpGraphifyClient';
import { GRAPHIFY_MCP_DEFAULT_URL } from './graphify/oauth';
import { MockGraphifyClient } from './graphify/MockGraphifyClient';
import type { GraphifyClient } from './graphify/GraphifyClient';
import { DEMO_REPO_FILES, MockGitHubClient } from './github/MockGitHubClient';
import { RestGitHubClient } from './github/RestGitHubClient';
import type { GitHubClient } from './github/GitHubClient';
import { DataApiYouTubeProvider, MockYouTubeProvider, UnconfiguredYouTubeProvider, type YouTubeProvider } from './youtube/YouTubeProvider';
import {
  UnconfiguredGitHubClient,
  UnconfiguredGraphifyClient,
  UnconfiguredModelProvider,
  UnconfiguredVideoProvider,
} from './unconfigured';

export interface Providers {
  model: ModelProvider;
  video: VideoProvider;
  graphify: GraphifyClient;
  github: GitHubClient;
  youtube: YouTubeProvider;
}

export type Env = Record<string, string | undefined>;

/**
 * Demo Mode: every provider is a local mock and labelled demo.
 * Live Mode: a provider is real when configured, otherwise "not configured".
 * Live Mode never falls back to mock data.
 */
export function createProviders(env: Env, mode: AppMode, extras: { graphifyOAuth?: GraphifyTokenSource } = {}): Providers {
  if (mode === 'demo') {
    return { model: new MockModelProvider(), video: new MockVideoProvider(), graphify: new MockGraphifyClient(), github: new MockGitHubClient({ ...DEMO_REPO_FILES }), youtube: new MockYouTubeProvider() };
  }
  return {
    model: createModelProvider(env),
    video: createVideoProvider(env),
    graphify: createGraphifyClient(env, extras.graphifyOAuth),
    github: createGitHubClient(env),
    youtube: createYouTubeProvider(env),
  };
}

/** Read-only channel numbers through the official YouTube Data API, when both values are set. */
export function createYouTubeProvider(env: Env): YouTubeProvider {
  if (env.YOUTUBE_API_KEY && env.YOUTUBE_CHANNEL_ID) return new DataApiYouTubeProvider({ apiKey: env.YOUTUBE_API_KEY, channelId: env.YOUTUBE_CHANNEL_ID });
  return new UnconfiguredYouTubeProvider();
}

export function createModelProvider(env: Env): ModelProvider {
  switch (env.MODEL_PROVIDER || 'none') {
    case 'anthropic':
      return new AnthropicModelProvider({
        apiKey: env.ANTHROPIC_API_KEY || undefined,
        model: env.ANTHROPIC_MODEL || undefined,
        models: { fast: env.ANTHROPIC_MODEL_FAST || undefined, standard: env.ANTHROPIC_MODEL_STANDARD || undefined },
      });
    case 'none':
    case 'mock': // mock exists only in Demo Mode
      return new UnconfiguredModelProvider();
    default:
      throw new Error(`Unknown MODEL_PROVIDER "${env.MODEL_PROVIDER}". Use "anthropic" (Live) or switch to Demo Mode.`);
  }
}

export function createVideoProvider(env: Env): VideoProvider {
  const id = env.VIDEO_PROVIDER || 'none';
  if (id === 'none' || id === 'mock') return new UnconfiguredVideoProvider(); // the simulation exists only in Demo Mode
  const adapter = VIDEO_ADAPTERS.find((a) => a.id === id);
  if (!adapter) throw new Error(`Unknown VIDEO_PROVIDER "${id}". Use ${VIDEO_ADAPTERS.map((a) => `"${a.id}"`).join(' or ')}, or add an adapter in packages/providers/src/video/adapters.ts.`);
  return adapter.create(env) ?? new UnconfiguredVideoProvider();
}

/**
 * Graphify needs only the repository. The MCP address defaults to the one Graphify gives
 * (https://api.graphify.com/mcp). Access comes from the OAuth sign-in in Settings, or, for headless use,
 * a workspace API token in GRAPHIFY_MCP_TOKEN.
 */
export function createGraphifyClient(env: Env, oauth?: GraphifyTokenSource): GraphifyClient {
  if (!env.GRAPHIFY_REPOSITORY) return new UnconfiguredGraphifyClient();
  if (!env.GRAPHIFY_MCP_TOKEN && !oauth) return new UnconfiguredGraphifyClient();
  return new McpGraphifyClient({ url: env.GRAPHIFY_MCP_URL || GRAPHIFY_MCP_DEFAULT_URL, token: env.GRAPHIFY_MCP_TOKEN || undefined, oauth, repository: env.GRAPHIFY_REPOSITORY });
}

export function createGitHubClient(env: Env): GitHubClient {
  if (env.GITHUB_TOKEN && env.GITHUB_REPOSITORY) {
    return new RestGitHubClient({ token: env.GITHUB_TOKEN, repository: env.GITHUB_REPOSITORY });
  }
  return new UnconfiguredGitHubClient();
}
