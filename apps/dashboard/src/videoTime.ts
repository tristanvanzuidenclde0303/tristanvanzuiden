import type { SubtitleCue } from '@sbos/types';

/** 75.5 → "1:15.5" */
export function formatTime(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds)) return '–';
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(1).padStart(4, '0')}`;
}

/** "1:15.5", "75.5", "00:01:15,500" → seconds. undefined when unreadable. */
export function parseTime(text: string): number | undefined {
  const t = text.trim().replace(',', '.');
  if (!t) return undefined;
  const parts = t.split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p) || p < 0) || parts.length > 3) return undefined;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

/**
 * Reads SRT, or simple lines such as "0:01.0 --> 0:03.5 Hallo allemaal".
 * Returns the cues and the line numbers it could not read.
 */
export function parseSubtitles(text: string): { cues: SubtitleCue[]; problems: number[] } {
  const cues: SubtitleCue[] = [];
  const problems: number[] = [];
  const lines = text.replace(/\r/g, '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*([\d:.,]+)\s*-->\s*([\d:.,]+)\s*(.*)$/);
    if (!m) continue;
    const start = parseTime(m[1]);
    const end = parseTime(m[2]);
    let body = m[3].trim();
    if (!body) {
      const rest: string[] = [];
      while (i + 1 < lines.length && lines[i + 1].trim() !== '' && !/-->/.test(lines[i + 1])) rest.push(lines[++i].trim());
      body = rest.join('\n');
    }
    if (start === undefined || end === undefined || end <= start || !body) problems.push(i + 1);
    else cues.push({ start, end, text: body });
  }
  return { cues, problems };
}

export function cuesToText(cues: SubtitleCue[]): string {
  return cues.map((c) => `${formatTime(c.start)} --> ${formatTime(c.end)} ${c.text.replace(/\n/g, ' ')}`).join('\n');
}
