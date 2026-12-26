import { RELEASE_PARTS, type ApprovalCheck, type ApprovalRequest, type ProviderKind, type YouTubeRelease } from '@sbos/types';
import type { App } from '../app';

const SERVICE: Record<ProviderKind, string> = { model: 'Claude', graphify: 'Graphify', github: 'GitHub', video: 'Videomaker', youtube: 'YouTube' };

function rights(app: App, a: ApprovalRequest, r?: YouTubeRelease): ApprovalCheck['rights'] {
  if (!a.toolName.startsWith('youtube.')) return a.toolName === 'web.search' ? { ok: true, text: 'Er wordt niets overgenomen. Bronnen worden met link bewaard.' } : { ok: true, text: 'Niet van toepassing: er gaat geen beeld, geluid of video naar buiten.' };
  const from = r?.from?.kind === 'short_factory' ? r.from.id : undefined;
  const short = from ? app.shortFactory.shortsOf(from).find((s) => s.releaseId === r!.id) : undefined;
  if (!short?.rights?.length) return { ok: false, text: 'Niet automatisch gecontroleerd. Controleer zelf of alle beelden, muziek en stemmen gebruikt mogen worden.' };
  const bad = short.rights.filter((x) => !x.ok);
  return bad.length ? { ok: false, text: `Nog niet rond: ${bad.map((x) => x.what).join(', ')}.` } : { ok: true, text: `Gecontroleerd: alle ${short.rights.length} onderdelen mogen gepubliceerd worden.` };
}

function risks(a: ApprovalRequest, rightsOk: boolean, r?: YouTubeRelease): string[] {
  const out: string[] = [];
  if (a.toolName === 'youtube.publish') out.push('Iedereen kan de video zien. Terugdraaien kan alleen jij, in YouTube Studio.');
  if (a.toolName === 'youtube.upload') {
    out.push(r?.publishAt ? 'YouTube maakt de video op het geplande moment vanzelf openbaar.' : 'De video staat daarna privé op je kanaal. Weghalen doe je zelf in YouTube Studio.');
    if (r && RELEASE_PARTS.some((p) => r.parts[p].status !== 'approved')) out.push('Niet alle onderdelen zijn (nog) goedgekeurd. De upload wordt dan geweigerd.');
  }
  if (a.toolName === 'github.create_pull_request') out.push('De code en beschrijving staan daarna op GitHub. Er wordt niets samengevoegd met main.');
  if (a.toolName === 'trading.change') out.push('Alleen virtueel geld. Een paper trade kan verlies geven; echte orders bestaan in deze app niet.');
  if (a.toolName === 'web.search') out.push('Webpagina’s kunnen fouten bevatten. Lees belangrijke bronnen zelf na.');
  if (!rightsOk) out.push('De rechten zijn niet volledig gecontroleerd. YouTube kan een video met onbekende rechten blokkeren.');
  if (!out.length) out.push(a.risk === 'low' ? 'Laag risico: je kunt het resultaat gewoon weggooien.' : 'Lees goed wat er gebeurt voordat je akkoord geeft.');
  return out;
}

/** What to weigh before you approve: costs, service, rights and risks. Worked out each time, so it is never old. */
export async function approvalCheck(app: App, a: ApprovalRequest): Promise<ApprovalCheck> {
  const tool = app.registry.describe().find((t) => t.name === a.toolName);
  const wanted = (a.input as { releaseId?: string } | undefined)?.releaseId;
  const video = a.toolName.startsWith('youtube.') && wanted ? (await app.youtubeReleases.list()).find((x) => x.id === wanted) : undefined;
  const r = rights(app, a, video);
  const cost = app.demoMode ? undefined : await app.costs.forApproval(a.id);
  return {
    cost,
    connector: cost?.connectors.join(', ') || (tool?.requires.length ? tool.requires.map((x) => SERVICE[x]).join(', ') : 'Geen: dit blijft op deze computer'),
    rights: r,
    risks: risks(a, r.ok, video),
    title: video?.title,
    description: video?.description,
  };
}
