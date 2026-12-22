/** Asset Library: your images, videos, audio, brand files, templates and scripts, with their rights. */

export const ASSET_KINDS = ['image', 'video', 'audio', 'thumbnail', 'logo', 'brand', 'template', 'script'] as const;
export type AssetKind = (typeof ASSET_KINDS)[number];

export const ASSET_KIND_LABELS: Record<AssetKind, string> = {
  image: 'Afbeelding',
  video: 'Video',
  audio: 'Audio',
  thumbnail: 'Thumbnail',
  logo: 'Logo',
  brand: 'Brand-bestand',
  template: 'Template',
  script: 'Script',
};

/** Where it came from. "internet" needs a licence you checked before it can be added at all. */
export const ASSET_SOURCES = ['own', 'video_studio', 'ai', 'stock', 'internet', 'client', 'other'] as const;
export type AssetSource = (typeof ASSET_SOURCES)[number];

export const ASSET_SOURCE_LABELS: Record<AssetSource, string> = {
  own: 'Zelf gemaakt',
  video_studio: 'Video Studio',
  ai: 'AI-gegenereerd',
  stock: 'Stockdienst',
  internet: 'Internet',
  client: 'Van klant of partner',
  other: 'Anders',
};

export const ASSET_RIGHTS = ['known', 'unknown', 'commercial', 'editorial', 'restricted'] as const;
export type AssetRights = (typeof ASSET_RIGHTS)[number];

export const ASSET_RIGHTS_LABELS: Record<AssetRights, string> = {
  known: 'Bekend',
  unknown: 'Onbekend',
  commercial: 'Commercieel toegestaan',
  editorial: 'Alleen redactioneel',
  restricted: 'Beperkt',
};

export const ASSET_STATUSES = ['concept', 'ready', 'in_use', 'archived'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const ASSET_STATUS_LABELS: Record<AssetStatus, string> = {
  concept: 'Concept',
  ready: 'Klaar',
  in_use: 'In gebruik',
  archived: 'Gearchiveerd',
};

export interface AssetFile {
  sha256: string;
  name: string;
  mime: string;
  size: number;
}

export interface Asset {
  id: string;
  name: string;
  kind: AssetKind;
  source: AssetSource;
  /** Who made it (you, a photographer, a tool). */
  maker?: string;
  /** Licence name, e.g. "CC BY 4.0", "Unsplash-licentie", "eigen werk". */
  licence?: string;
  /** Where the original and its licence can be found. */
  downloadUrl?: string;
  licenceUrl?: string;
  /** Text that has to be shown with it, e.g. the maker of a CC BY picture. */
  credit?: string;
  /** The AI model that made it. */
  model?: string;
  rights: AssetRights;
  /** You checked the licence yourself (required for anything from the internet). */
  licenceVerified: boolean;
  /** Your own notes on how it may be used (credit line, platforms, end date). */
  rightsNote?: string;
  project?: string;
  tags: string[];
  /** Date of the asset (made, bought or downloaded), YYYY-MM-DD. */
  date?: string;
  status: AssetStatus;
  file?: AssetFile;
  createdAt: string;
  updatedAt: string;
}

/**
 * Whether you may use it commercially without a doubt, and if not, why. Only "Commercieel toegestaan" with a
 * checked licence (or your own work) is safe; anything else gets a warning.
 */
export function commercialUse(a: Pick<Asset, 'rights' | 'licenceVerified' | 'source'>): { safe: boolean; warning?: string } {
  if (a.rights === 'commercial' && (a.licenceVerified || a.source === 'own')) return { safe: true };
  if (a.rights === 'commercial') return { safe: false, warning: 'Commercieel toegestaan, maar de licentie is nog niet door jou gecontroleerd.' };
  if (a.rights === 'editorial') return { safe: false, warning: 'Alleen redactioneel: niet gebruiken in advertenties, producten of gesponsorde content.' };
  if (a.rights === 'restricted') return { safe: false, warning: 'Beperkte rechten: lees de voorwaarden voordat je dit gebruikt.' };
  if (a.rights === 'known') return { safe: false, warning: 'Rechten bekend, maar niet als commercieel vastgelegd. Controleer of commercieel gebruik mag.' };
  return { safe: false, warning: 'Rechten onbekend: niet commercieel gebruiken tot je de licentie weet.' };
}
