import { z } from 'zod';
import { RELEASE_PARTS, type ReleasePart } from '@sbos/types';
import { defineTool } from '../defineTool';
import type { ToolDeps } from '../ports';

const PART_LABEL: Record<ReleasePart, string> = { title: 'Titel', description: 'Beschrijving', thumbnail: 'Thumbnail', video: 'Video' };

function port(deps: ToolDeps) {
  if (!deps.youtubeReleases) throw new Error('YouTube-releases zijn hier niet beschikbaar.');
  return deps.youtubeReleases;
}

/**
 * Approves one part of a YouTube release (title, description, thumbnail or video).
 * Runs only after you approve it in the Approval Center. Nothing leaves this computer.
 */
export const youtubeApprovePart = defineTool({
  name: 'youtube.approve_part',
  description: 'Keur één onderdeel van een YouTube-video goed (titel, beschrijving, thumbnail of video). Uploadt niets.',
  risk: 'low',
  policy: 'approval',
  external: false,
  requires: [],
  input: z.object({ releaseId: z.string(), part: z.enum(RELEASE_PARTS), hash: z.string().min(8).max(128) }),
  summarize: (input) => `YouTube: ${PART_LABEL[input.part].toLowerCase()} goedkeuren`,
  async preview(input, deps) {
    return (await port(deps).describePart(input.releaseId, input.part)).preview;
  },
  async details(input, deps) {
    const d = await port(deps).describePart(input.releaseId, input.part);
    return {
      action: `${PART_LABEL[input.part]} goedkeuren. Er wordt niets geüpload of gepubliceerd; uploaden vraagt daarna een aparte goedkeuring.`,
      target: d.target,
      sends: 'Niets: dit blijft op deze computer.',
      files: [],
    };
  },
  async run(input, deps) {
    return { data: await port(deps).approvePart(input.releaseId, input.part, input.hash), origin: 'user' };
  },
});

/**
 * Uploads the approved video to your own channel as PRIVATE, with the approved title, description and
 * thumbnail. Runs only after you approve it in the Approval Center. With a moment you planned, YouTube makes it public
 * then; the approval says so. Otherwise it stays private.
 */
export const youtubeUpload = defineTool({
  name: 'youtube.upload',
  description: 'Upload een volledig goedgekeurde video privé (of privé tot een moment dat jij koos) naar je eigen YouTube-kanaal.',
  risk: 'high',
  policy: 'approval',
  external: true,
  requires: ['youtube'],
  input: z.object({ releaseId: z.string(), hash: z.string().min(8).max(128) }),
  summarize: () => 'YouTube: video uploaden naar je kanaal (privé of gepland)',
  async preview(input, deps) {
    return (await port(deps).describeUpload(input.releaseId)).preview;
  },
  async details(input, deps) {
    const d = await port(deps).describeUpload(input.releaseId);
    return {
      action: d.publishAt
        ? `De video uploaden naar je eigen YouTube-kanaal. Hij is privé tot ${d.publishAt}; dan maakt YouTube hem vanzelf openbaar.`
        : 'De video privé uploaden naar je eigen YouTube-kanaal, met de goedgekeurde titel, beschrijving en thumbnail. Hij wordt niet openbaar: dat vraagt daarna een aparte goedkeuring.',
      target: d.target,
      sends: 'Het videobestand, de titel, de beschrijving, de tags en de thumbnail, naar YouTube (Google), via je eigen aanmelding.',
      files: d.files,
    };
  },
  async run(input, deps) {
    return { data: await port(deps).upload(input.releaseId, input.hash), origin: 'external' };
  },
});

/** Makes one uploaded video public. The last step, with its own approval after you looked at the private video. */
export const youtubePublish = defineTool({
  name: 'youtube.publish',
  description: 'Zet een video die al privé op je kanaal staat openbaar. Alleen na jouw aparte goedkeuring.',
  risk: 'high',
  policy: 'approval',
  external: true,
  requires: ['youtube'],
  input: z.object({ releaseId: z.string(), videoId: z.string().min(5).max(40) }),
  summarize: () => 'YouTube: video OPENBAAR maken',
  async preview(input, deps) {
    return (await port(deps).describePublish(input.releaseId)).preview;
  },
  async details(input, deps) {
    const d = await port(deps).describePublish(input.releaseId);
    return { action: 'De video openbaar maken. Vanaf dat moment kan iedereen hem zien.', target: d.target, sends: 'Alleen de nieuwe zichtbaarheid van deze ene video, naar YouTube (Google), via je eigen aanmelding.', files: [] };
  },
  async run(input, deps) {
    return { data: await port(deps).publish(input.releaseId, input.videoId), origin: 'external' };
  },
});
