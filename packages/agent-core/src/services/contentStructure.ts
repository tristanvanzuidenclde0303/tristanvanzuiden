import { CONTENT_FORMATS, CONTENT_FORMAT_LABELS, type CalendarItem, type ContentFormat, type ContentStructure } from '@sbos/types';

/**
 * Reads the channel-specific shape out of a text: slides, hooks, a thread,
 * a newsletter subject or calendar rows. Returns undefined when the text does
 * not have that shape; the plain text is then shown as is.
 */
export function parseStructure(format: ContentFormat, text: string): ContentStructure | undefined {
  switch (format) {
    case 'carousel':
      return slides(text);
    case 'hooks':
      return hooks(text);
    case 'x_post':
      return thread(text);
    case 'newsletter':
      return newsletter(text);
    case 'content_calendar':
    case 'upload_plan':
      return calendar(text);
    case 'yt_titles':
      return hooks(text);
    default:
      return undefined;
  }
}

function slides(text: string): ContentStructure | undefined {
  const parts = text.split(/^\s*(?:#+\s*)?(?:\*\*)?(?:slide|dia)\s*(\d+)\s*(?:\*\*)?\s*[:.\-–—]?\s*(?:\*\*)?/gim);
  const found: { n: number; text: string }[] = [];
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i + 1]?.trim();
    if (body) found.push({ n: Number(parts[i]), text: body });
  }
  return found.length >= 2 ? { type: 'slides', slides: found } : undefined;
}

function hooks(text: string): ContentStructure | undefined {
  const list = [...text.matchAll(/^\s*(?:\d+[.)]|[-*•])\s+(.+)$/gm)].map((m) => m[1].trim().replace(/^"(.*)"$/, '$1'));
  return list.length >= 2 ? { type: 'hooks', hooks: list } : undefined;
}

function thread(text: string): ContentStructure | undefined {
  const numbered = text.split(/^\s*\d+\s*\/\s*\d*\s*/m).map((p) => p.trim()).filter(Boolean);
  const posts = (numbered.length >= 2 ? numbered : [text.trim()]).map((p) => ({ text: p, chars: [...p].length }));
  return { type: 'thread', posts };
}

function newsletter(text: string): ContentStructure | undefined {
  const subject = text.match(/^\s*(?:\*\*)?onderwerp(?:regel)?(?:\*\*)?\s*:\s*(.+)$/im)?.[1]?.trim();
  const preheader = text.match(/^\s*(?:\*\*)?preheader(?:\*\*)?\s*:\s*(.+)$/im)?.[1]?.trim();
  return subject || preheader ? { type: 'newsletter', subject, preheader } : undefined;
}

const COLUMN_NAMES: Record<keyof CalendarItem, RegExp> = {
  date: /^(datum|dag|date|wanneer)/i,
  channel: /^(kanaal|platform|channel)/i,
  topic: /^(onderwerp|topic|idee|thema)/i,
  format: /^(format|vorm|type)/i,
  goal: /^(doel|goal)/i,
};

function calendar(text: string): ContentStructure | undefined {
  const rows = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('|') && !/^\|[\s:|-]+\|?$/.test(l))
    .map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim().replace(/\*\*/g, '')));
  if (rows.length < 2) return undefined;
  const [header, ...body] = rows;
  const col = (key: keyof CalendarItem) => header.findIndex((h) => COLUMN_NAMES[key].test(h));
  const idx = { date: col('date'), channel: col('channel'), topic: col('topic'), format: col('format'), goal: col('goal') };
  if (idx.topic < 0) return undefined;
  const items: CalendarItem[] = body
    .map((cells) => ({
      date: idx.date >= 0 ? cells[idx.date] ?? '' : '',
      channel: idx.channel >= 0 ? cells[idx.channel] ?? '' : '',
      topic: cells[idx.topic] ?? '',
      format: idx.format >= 0 ? formatFromText(cells[idx.format] ?? '', idx.channel >= 0 ? cells[idx.channel] : '') : undefined,
      goal: idx.goal >= 0 ? cells[idx.goal] || undefined : undefined,
    }))
    .filter((i) => i.topic);
  return items.length ? { type: 'calendar', items } : undefined;
}

/** Maps "LinkedIn-post", "carrousel", "Reel"… to a format; falls back to the channel. */
export function formatFromText(format: string, channel = ''): ContentFormat | undefined {
  const f = format.toLowerCase();
  const exact = CONTENT_FORMATS.find((k) => CONTENT_FORMAT_LABELS[k].toLowerCase() === f);
  if (exact) return exact;
  if (/carro?usel|carrousel/.test(f)) return 'carousel';
  if (/script|reel|video|short|tiktok/.test(f)) return 'script';
  if (/nieuwsbrief|newsletter|mail/.test(f)) return 'newsletter';
  if (/hook/.test(f)) return 'hooks';
  if (/caption/.test(f)) return 'caption';
  if (/thread|tweet/.test(f)) return 'x_post';
  const c = `${f} ${channel.toLowerCase()}`;
  if (/linkedin/.test(c)) return 'linkedin_post';
  if (/instagram|insta/.test(c)) return 'instagram_post';
  if (/\bx\b|twitter/.test(c)) return 'x_post';
  return undefined;
}
