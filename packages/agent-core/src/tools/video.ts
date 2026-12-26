import { z } from 'zod';
import { defineTool } from '../defineTool';

const LOCAL_OPS = ['hooks_titles', 'captions', 'description'] as const;

export const videoPrepare = defineTool({
  name: 'video.prepare',
  description: 'Bedenk hooks, titels, captions of een beschrijving voor een video. Rendert niets.',
  risk: 'low',
  policy: 'auto',
  external: false,
  requires: ['model'],
  input: z.object({
    topic: z.string().min(1).max(2000),
    operation: z.enum(LOCAL_OPS),
    sourceVideo: z.string().max(2000).optional(),
    /** Keep the result on this video project. */
    projectId: z.string().optional(),
  }),
  summarize: (input) => `Videoconcept (${input.operation}): ${input.topic.slice(0, 80)}`,
  async run(input, deps) {
    const result = await deps.model.generate({
      tier: 'standard',
      system: 'Je bent een video-editor. Geef concrete, korte suggesties in het Nederlands. Verzin geen feiten.',
      prompt:
        input.operation === 'hooks_titles'
          ? `Geef 5 hooks en 5 titels voor een korte video over: ${input.topic}`
          : input.operation === 'description'
            ? `Schrijf een videobeschrijving (YouTube of post) voor een video over: ${input.topic}\nEerste twee regels met de kern, daarna een korte samenvatting, [LINK] waar een link hoort en 3 hashtags. Verzin geen feiten over de inhoud.`
            : `Schrijf 3 caption-varianten voor een video over: ${input.topic}`,
    });
    if (input.projectId) await deps.videoJobs.saveSuggestion(input.projectId, input.operation === 'hooks_titles' ? 'hooks' : input.operation === 'description' ? 'description' : 'caption', result.text);
    return {
      data: { operation: input.operation, topic: input.topic, suggestions: result.text, model: result.model, projectId: input.projectId },
      origin: result.demo ? 'demo' : 'model',
    };
  },
});

/**
 * Starts a stored render job at the configured provider (VIDEO_PROVIDER).
 * Always waits for approval: renders cost time or money, and hosted providers receive your video.
 */
export const videoRender = defineTool({
  name: 'video.render',
  description: 'Start een opgeslagen renderjob bij de ingestelde videoprovider. Vereist goedkeuring.',
  risk: 'medium',
  policy: 'approval',
  external: true,
  requires: ['video'],
  input: z.object({ jobId: z.string(), label: z.string().max(200).optional() }),
  summarize: (input) => `Video renderen: ${input.label ?? input.jobId}`,
  editable: [{ key: 'label', label: 'Naam van de render' }],
  preview: (input, deps) => deps.videoJobs.describe(input.jobId),
  async details(input, deps) {
    const job = await deps.videoJobs.get(input.jobId);
    const where = !job ? 'de videoprovider' : job.demo ? 'demo-provider (DEMO DATA, niets echts)' : job.external ? `externe videodienst (${job.provider})` : `${job.provider} op deze computer`;
    return {
      action: job?.kind === 'thumbnail' ? 'Een thumbnail maken' : 'De video renderen met de gekozen bewerkingen',
      target: `${job?.title ?? input.jobId} · ${where}`,
      sends: job?.external ? 'Het bronbestand en de bewerkingen (knippen, formaat, ondertitels) gaan naar de videodienst.' : 'Niets: het renderen gebeurt op deze computer.',
      files: job?.inputAssetId ? [{ path: `bronvideo ${job.inputAssetId}`, change: job.external ? 'uploaden' : 'lezen' }] : [],
    };
  },
  async run(input, deps) {
    const job = await deps.videoJobs.start(input.jobId);
    return { data: job, origin: job.demo ? 'demo' : job.external ? 'external' : 'user' };
  },
});
