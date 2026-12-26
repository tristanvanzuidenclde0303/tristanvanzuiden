import type { GraphifyIndexInfo, GraphifyLookupResult, ImpactReport, ProviderCheck } from '@sbos/types';
import { ProviderNotConfiguredError, notConfiguredDetail } from './errors';
import type { GenerateResult, ModelProvider } from './model/ModelProvider';
import type { GraphifyAnswer, GraphifyClient, GraphifyStatus } from './graphify/GraphifyClient';
import type { GitHubClient, PullRequestResult, RepoFile } from './github/GitHubClient';
import type { VideoProvider, VideoRenderState } from './video/VideoProvider';

/**
 * Live Mode stand-ins for providers without configuration. They return no
 * data at all: every call fails with a clear "not configured" error.
 */
export class UnconfiguredModelProvider implements ModelProvider {
  readonly id = 'none';
  readonly demo = false;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: this.id, detail: notConfiguredDetail('model') };
  }
  async generate(): Promise<GenerateResult> {
    throw new ProviderNotConfiguredError('model');
  }
}

export class UnconfiguredGraphifyClient implements GraphifyClient {
  readonly demo = false;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: 'none', detail: notConfiguredDetail('graphify') };
  }
  async status(): Promise<GraphifyStatus> {
    return { configured: false, demo: false };
  }
  async overview(): Promise<GraphifyIndexInfo> {
    throw new ProviderNotConfiguredError('graphify');
  }
  async lookup(): Promise<GraphifyLookupResult> {
    throw new ProviderNotConfiguredError('graphify');
  }
  async query(): Promise<GraphifyAnswer> {
    throw new ProviderNotConfiguredError('graphify');
  }
  async impact(): Promise<ImpactReport> {
    throw new ProviderNotConfiguredError('graphify');
  }
}

export class UnconfiguredGitHubClient implements GitHubClient {
  readonly demo = false;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: 'none', detail: notConfiguredDetail('github') };
  }
  async readFile(): Promise<RepoFile | undefined> {
    throw new ProviderNotConfiguredError('github');
  }
  async listCommits(): Promise<never[]> {
    throw new ProviderNotConfiguredError('github');
  }
  async listBranches(): Promise<never[]> {
    throw new ProviderNotConfiguredError('github');
  }
  async checkRuns(): Promise<never[]> {
    throw new ProviderNotConfiguredError('github');
  }
  async createPullRequest(): Promise<PullRequestResult> {
    throw new ProviderNotConfiguredError('github');
  }
}

export class UnconfiguredVideoProvider implements VideoProvider {
  readonly id = 'none';
  readonly demo = false;
  readonly external = false;
  readonly supports = [] as const;
  async check(): Promise<ProviderCheck> {
    return { state: 'not_configured', id: this.id, detail: notConfiguredDetail('video') };
  }
  describeTransfer(): string {
    return 'Geen videoprovider ingesteld.';
  }
  async start(): Promise<{ providerJobId: string }> {
    throw new ProviderNotConfiguredError('video');
  }
  async poll(): Promise<VideoRenderState> {
    return { state: 'failed', progress: 0, error: notConfiguredDetail('video') };
  }
}
