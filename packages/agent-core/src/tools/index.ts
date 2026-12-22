import type { ToolDefinition } from '../defineTool';
import { assistantWrite, brainPriorities, codeAnalyzeChange, filesRelevant, filesSummarize } from './assistant';
import { brainRelatedIdeas, brainToday, githubRecentChanges, planningFeaturePlan } from './brain';
import { contentApprove, contentDraft, contentRepurpose, contentSchedule } from './content';
import { codeExplain, githubBranches } from './code';
import { githubCreatePullRequest, githubPrepareChange, githubRead } from './github';
import { graphifyImpact, graphifyLookup, graphifyQuery } from './graphify';
import { memorySave, memorySearch } from './memory';
import { notificationsPrepare } from './notifications';
import { projectsCreate, tasksCreate } from './planning';
import { videoPrepare, videoRender } from './video';
import { webSearch } from './research';
import { marketRead } from './market';
import { tradingChange } from './trading';
import { youtubeApprovePart, youtubePublish, youtubeUpload } from './youtube';

import { costsReport, shortsCheck, shortsNext, youtubeReport } from './reports';

export const ALL_TOOLS: ToolDefinition[] = [
  memorySearch,
  memorySave,
  projectsCreate,
  tasksCreate,
  contentDraft,
  contentRepurpose,
  videoPrepare,
  videoRender,
  graphifyQuery,
  graphifyImpact,
  graphifyLookup,
  githubRead,
  githubPrepareChange,
  githubCreatePullRequest,
  githubBranches,
  codeExplain,
  notificationsPrepare,
  brainToday,
  brainRelatedIdeas,
  planningFeaturePlan,
  githubRecentChanges,
  contentApprove,
  contentSchedule,
  brainPriorities,
  assistantWrite,
  filesRelevant,
  filesSummarize,
  codeAnalyzeChange,
  webSearch,
  marketRead,
  tradingChange,
  youtubeApprovePart,
  youtubeUpload,
  youtubePublish,
  costsReport,
  youtubeReport,
  shortsNext,
  shortsCheck,
] as ToolDefinition[];

export * from './assistant';
export * from './trading';
export * from './brain';

export * from './content';
export * from './github';
export * from './graphify';
export * from './memory';
export * from './notifications';
export * from './planning';
export * from './video';
export * from './research';
export * from './market';
export * from './youtube';
