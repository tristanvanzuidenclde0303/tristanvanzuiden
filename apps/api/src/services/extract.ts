import { inflateRawSync, inflateSync } from 'node:zlib';

/** Hard cap on decompressed output: a small file can never unpack into gigabytes. */
const MAX_INFLATE = 20 * 1024 * 1024;

/**
 * Reads the text out of an uploaded file, locally. No external service, no extra packages.
 * PDF and Word are best effort: when the result does not look like real text, it is not used,
 * so a model never answers from garbage.
 */
export interface Extracted {
  text: string;
  method: 'text' | 'html' | 'pdf' | 'docx' | 'none';
  /** Why there is no text, in plain words. */
  note?: string;
}

const MAX_CHARS = 500_000;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|log|yaml|yml|xml|srt|vtt)$/i;

export function extractText(name: string, mime: string, data: Buffer): Extracted {
  try {
    if (/\.pdf$/i.test(name) || mime === 'application/pdf') return checked(pdfText(data), 'pdf', 'Dit PDF-bestand bevat geen leesbare tekst (bijvoorbeeld een scan). Het is wel bewaard en te downloaden.');
    if (/\.docx$/i.test(name) || mime.includes('wordprocessingml')) return checked(docxText(data), 'docx', 'De tekst van dit Word-bestand kon niet worden gelezen. Het is wel bewaard en te downloaden.');
    if (/\.html?$/i.test(name) || mime === 'text/html') return checked(stripHtml(data.toString('utf8')), 'html');
    if (mime.startsWith('text/') || mime === 'application/json' || TEXT_EXT.test(name)) return checked(data.toString('utf8').replace(/^\uFEFF/, ''), 'text');
  } catch {
    return { text: '', method: 'none', note: 'De tekst kon niet worden gelezen. Het bestand is wel bewaard en te downloaden.' };
  }
  return { text: '', method: 'none', note: 'Van dit soort bestand (bijvoorbeeld een afbeelding of video) wordt geen tekst gelezen. Het is wel bewaard en te downloaden.' };
}

/** Rejects output that is mostly symbols: better no text than wrong text. */
function checked(raw: string, method: Extracted['method'], note = 'Geen leesbare tekst gevonden.'): Extracted {
  const text = raw.replace(/\r\n?/g, '\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS);
  const sample = text.slice(0, 5000);
  const letters = (sample.match(/[\p{L}\p{N}\s.,;:!?'"()-]/gu) ?? []).length;
  if (!text || (sample.length > 50 && letters / sample.length < 0.75)) return { text: '', method: 'none', note };
  return { text, method };
}

function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h\d|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/** Text from PDF content streams (Tj/TJ operators), inflating compressed streams with zlib. */
function pdfText(data: Buffer): string {
  const src = data.toString('latin1');
  const out: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const start = m.index + m[0].length;
    const end = src.indexOf('endstream', start);
    if (end < 0) break;
    const dict = src.slice(Math.max(0, m.index - 300), m.index);
    let body = data.subarray(start, end);
    if (/FlateDecode/.test(dict)) {
      try {
        body = inflateSync(body, { maxOutputLength: MAX_INFLATE });
      } catch {
        continue;
      }
    } else if (/\/Filter/.test(dict)) continue;
    const s = body.toString('latin1');
    if (!/T[Jj*']/.test(s)) continue;
    out.push(textOperators(s));
    re.lastIndex = end;
  }
  return out.join('\n');
}

function textOperators(s: string): string {
  const lines: string[] = [];
  let line = '';
  const tokens = /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")|\[(?:[^\]]*)\]\s*TJ|T\*|\bTd\b|\bTD\b|\bET\b/g;
  let t: RegExpExecArray | null;
  while ((t = tokens.exec(s))) {
    const tok = t[0];
    if (/^(T\*|Td|TD|ET)$/.test(tok.trim())) {
      if (line.trim()) lines.push(line.trim());
      line = '';
    } else if (tok.startsWith('[')) {
      for (const part of tok.match(/\((?:\\.|[^\\)])*\)|-?\d+(\.\d+)?/g) ?? []) {
        if (part.startsWith('(')) line += unescapePdf(part.slice(1, -1));
        else if (Number(part) < -200) line += ' ';
      }
    } else line += unescapePdf(tok.slice(1, tok.lastIndexOf(')')));
  }
  if (line.trim()) lines.push(line.trim());
  return lines.join('\n');
}

function unescapePdf(s: string): string {
  return s.replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_, c: string) => {
    if (/^[0-7]+$/.test(c)) return String.fromCharCode(parseInt(c, 8));
    return ({ n: '\n', r: '', t: ' ', b: '', f: '' } as Record<string, string>)[c] ?? c;
  });
}

/** word/document.xml from the .docx zip, paragraphs kept. */
function docxText(data: Buffer): string {
  const entry = zipEntry(data, 'word/document.xml');
  if (!entry) return '';
  return entry
    .toString('utf8')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function zipEntry(zip: Buffer, wanted: string): Buffer | undefined {
  // End of central directory record.
  const eocd = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) return undefined;
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let i = 0; i < count && p + 46 <= zip.length; i++) {
    if (zip.readUInt32LE(p) !== 0x02014b50) return undefined;
    const method = zip.readUInt16LE(p + 10);
    const size = zip.readUInt32LE(p + 20);
    const unpacked = zip.readUInt32LE(p + 24);
    const nameLen = zip.readUInt16LE(p + 28);
    const extraLen = zip.readUInt16LE(p + 30);
    const commentLen = zip.readUInt16LE(p + 32);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.toString('utf8', p + 46, p + 46 + nameLen);
    if (name === wanted) {
      const lNameLen = zip.readUInt16LE(local + 26);
      const lExtraLen = zip.readUInt16LE(local + 28);
      const body = zip.subarray(local + 30 + lNameLen + lExtraLen, local + 30 + lNameLen + lExtraLen + size);
      if (unpacked > MAX_INFLATE) return undefined;
      return method === 8 ? inflateRawSync(body, { maxOutputLength: MAX_INFLATE }) : method === 0 ? body : undefined;
    }
    p += 46 + nameLen + extraLen + commentLen;
  }
  return undefined;
}
