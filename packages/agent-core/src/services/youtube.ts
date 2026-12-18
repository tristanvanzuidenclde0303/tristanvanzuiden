import { z } from 'zod';
import type { ShortConcept, SubtitleCue } from '@sbos/types';

/** "75.5" seconds → "01:15", or "1:02:03" past an hour. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** "1:02:03", "02:03" or "2:03.5" → seconds. */
export function parseClock(value: string): number | undefined {
  const m = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/.exec(value.trim());
  if (!m) return undefined;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]) + (m[4] ? Number(`0.${m[4]}`) : 0);
}

function srtTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const pad = (n: number, l = 2) => String(n).padStart(l, '0');
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor((ms % 3_600_000) / 60_000))}:${pad(Math.floor((ms % 60_000) / 1000))},${pad(ms % 1000, 3)}`;
}

export function toSrt(cues: SubtitleCue[]): string {
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
}

const STAMP = /^\s*\[?((?:\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\]?\s*(?:[-–—|]\s*)?(.*)$/;

/** Lines that start with a timestamp: "[00:12] text" or "00:12 - text". Returns [] when there are none. */
export function cuesFromTranscript(text: string): SubtitleCue[] {
  const rows: { start: number; text: string }[] = [];
  for (const line of text.split('\n')) {
    const m = STAMP.exec(line);
    const start = m ? parseClock(m[1]) : undefined;
    if (m && start !== undefined && m[2].trim()) rows.push({ start, text: m[2].trim() });
    else if (rows.length && line.trim()) rows[rows.length - 1].text += ` ${line.trim()}`;
  }
  return rows.map((r, i) => ({ start: r.start, end: Math.max(r.start + 1, Math.min(rows[i + 1]?.start ?? r.start + estimate(r.text), r.start + 7)), text: wrap(r.text) }));
}

/** A script without timestamps: timing estimated at about 2.5 words per second. Marked as an estimate by the caller. */
export function cuesFromScript(text: string, wordsPerSecond = 2.5): SubtitleCue[] {
  const clean = text
    .split('\n')
    .map((l) => l.replace(/\[[^\]]*\]/g, '').trim())
    .filter(Boolean)
    .join(' ');
  const sentences = clean.match(/[^.!?]+[.!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const chunks: string[] = [];
  for (const s of sentences) {
    const words = s.split(/\s+/);
    for (let i = 0; i < words.length; i += 12) chunks.push(words.slice(i, i + 12).join(' '));
  }
  let at = 0;
  return chunks.map((c) => {
    const dur = Math.max(1.2, c.split(/\s+/).length / wordsPerSecond);
    const cue = { start: at, end: at + dur, text: wrap(c) };
    at += dur;
    return cue;
  });
}

const estimate = (t: string) => Math.max(1.5, t.split(/\s+/).length / 2.5);

/** At most two lines of about 42 characters. */
function wrap(text: string): string {
  if (text.length <= 42) return text;
  const words = text.split(' ');
  let first = '';
  while (words.length && (first + ' ' + words[0]).trim().length <= Math.ceil(text.length / 2) + 4) first = `${first} ${words.shift()}`.trim();
  return `${first}\n${words.join(' ')}`;
}

/** Subtitle cues of a video project as a transcript with timestamps. */
export function transcriptFromCues(cues: SubtitleCue[]): string {
  return cues.map((c) => `[${clock(c.start)}] ${c.text.replace(/\n/g, ' ')}`).join('\n');
}

export const SHORTS_SYSTEM = `Je maakt van een lange video meerdere YouTube Shorts (max 60 seconden, verticaal), alleen op basis van de tekst die je krijgt.
Regels:
- Verzin geen inhoud die niet in de tekst staat. Elke Short gebruikt één fragment uit de video.
- Gebruik voor start en end alleen tijdcodes die in de tekst staan. Staan er geen tijdcodes in, laat start en end dan weg.
- Een fragment duurt hoogstens 60 seconden.
- Antwoord uitsluitend met JSON: een array van objecten met de velden title, start, end, hook, script, onScreen, cta, why.
- title: max 70 tekens. hook: de eerste 1–2 seconden. script: per scène een regel "[0–2s] beeld | tekst op beeld | gesproken tekst". why: waarom dit fragment werkt.
- Schrijf in het Nederlands.`;

export function shortsPrompt(title: string, transcript: string, count: number): string {
  return `Shorts uit lange video: "${title}"\nMaak ${count} Shorts-concepten.\n\nTekst van de video:\n${transcript.slice(0, 40_000)}`;
}

const concept = z.object({
  title: z.string().trim().min(1).max(120),
  start: z.string().trim().optional().nullable(),
  end: z.string().trim().optional().nullable(),
  hook: z.string().trim().min(1).max(500),
  script: z.string().trim().min(1).max(4000),
  onScreen: z.string().trim().max(500).optional().nullable(),
  cta: z.string().trim().max(300).optional().nullable(),
  why: z.string().trim().max(800).optional().nullable(),
});

/**
 * Reads the model's JSON. Timestamps that are not in the transcript, run backwards or last longer than
 * 60 seconds are removed (the concept stays, marked [CHECK]). Returns the concepts and how many were dropped.
 */
export function parseShorts(text: string, transcript: string): { concepts: ShortConcept[]; dropped: number; fixedTimes: number } {
  const json = /\[[\s\S]*\]/.exec(text)?.[0];
  if (!json) return { concepts: [], dropped: 0, fixedTimes: 0 };
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { concepts: [], dropped: 0, fixedTimes: 0 };
  }
  if (!Array.isArray(raw)) return { concepts: [], dropped: 0, fixedTimes: 0 };
  const known = new Set(cuesFromTranscript(transcript).map((c) => Math.round(c.start)));
  const maxKnown = Math.max(0, ...known);
  let dropped = 0;
  let fixedTimes = 0;
  const concepts: ShortConcept[] = [];
  for (const item of raw.slice(0, 12)) {
    const p = concept.safeParse(item);
    if (!p.success) {
      dropped++;
      continue;
    }
    const c = p.data;
    let start = c.start ? parseClock(c.start) : undefined;
    let end = c.end ? parseClock(c.end) : undefined;
    const valid = start !== undefined && end !== undefined && known.size > 0 && end > start && end - start <= 61 && known.has(Math.round(start)) && end <= maxKnown + 60;
    if ((c.start || c.end) && !valid) {
      fixedTimes++;
      start = end = undefined;
    }
    concepts.push({
      title: c.title,
      start: start !== undefined && valid ? clock(start) : undefined,
      end: end !== undefined && valid ? clock(end) : undefined,
      hook: c.hook,
      script: c.script,
      onScreen: c.onScreen ?? undefined,
      cta: c.cta ?? undefined,
      why: c.why ?? '',
    });
  }
  return { concepts, dropped, fixedTimes };
}

/** The draft text of one Short. */
export function shortText(c: ShortConcept, source: string): string {
  return [
    `Titel: ${c.title}`,
    c.start && c.end ? `Fragment: ${c.start}–${c.end} uit "${source}"` : `Fragment: [CHECK: kies het fragment in "${source}", er waren geen tijdcodes]`,
    `Hook (0–2s): ${c.hook}`,
    '',
    c.script,
    c.onScreen ? `\nTekst op beeld: ${c.onScreen}` : '',
    c.cta ? `CTA: ${c.cta}` : '',
    c.why ? `\nWaarom dit fragment: ${c.why}` : '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}
