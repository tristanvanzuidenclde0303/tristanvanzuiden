import {
  LIBRARY_CATEGORIES,
  type BrandContext,
  type BrainEntity,
  type DataOrigin,
  type FileRecord,
  type FileText,
  type LibraryAnswer,
  type LibraryCategory,
  type LibraryItem,
  type LibrarySource,
  type LibrarySummary,
} from '@sbos/types';
import type { ModelProvider } from '@sbos/providers';
import type { BrainStore } from '../store/BrainStore';
import type { BlobStore } from '../store/BlobStore';
import { extractText } from './extract';

export const FILE_TEXT = 'file_text';
export const MEMORY_TAG = 'geheugen';
export const NOT_FOUND = 'Dit staat niet in je bestanden.';

export class LibraryError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

const STOP = new Set('de het een en of van voor over met in op aan te om bij is zijn was wat wie waar wanneer hoe welke welk mijn mij ik je jij jouw dit dat deze die er niet wel ook nog als dan maar door naar uit tot heb heeft hebben kan kun moet wordt worden the and for of to in is are what how'.split(' '));
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const terms = (q: string) => [...new Set(norm(q).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 && !STOP.has(w)))];
const categoryOf = (e: BrainEntity): LibraryCategory => ((LIBRARY_CATEGORIES as readonly string[]).includes(String(e.meta.category)) ? (e.meta.category as LibraryCategory) : 'inbox');

const TYPE_TEST: Record<string, (f: FileRecord | undefined) => boolean> = {
  pdf: (f) => !!f && (f.mime === 'application/pdf' || /\.pdf$/i.test(f.name)),
  text: (f) => !!f && (f.mime.startsWith('text/') || /\.(txt|md|csv|json|docx?|html?)$/i.test(f.name)),
  image: (f) => !!f && f.mime.startsWith('image/'),
  other: (f) => !f || !(TYPE_TEST.pdf(f) || TYPE_TEST.text(f) || TYPE_TEST.image(f)),
};

const ASK_SYSTEM = `Je beantwoordt vragen uitsluitend met de bronnen die je krijgt: de eigen bestanden en het eigen geheugen van de gebruiker.
Regels:
- Gebruik geen kennis van buiten de bronnen. Verzin niets.
- Verwijs bij elke bewering naar de bron met [n], bijvoorbeeld [1] of [2][3].
- Staat het antwoord niet in de bronnen, antwoord dan precies: "${NOT_FOUND}" en verder niets.
- Staat het er gedeeltelijk in, beantwoord dan dat deel en zeg duidelijk welk deel niet in de bestanden staat.
- Schrijf in het Nederlands, kort en helder.`;

const SUMMARY_SYSTEM = `Je vat één bestand samen in het Nederlands, alleen op basis van de tekst die je krijgt. Verzin niets.
Geef eerst een samenvatting van hoogstens 8 zinnen. Schrijf daarna een regel "Belangrijk:" met daaronder 3 tot 5 korte feiten die het waard zijn om te onthouden, elk op een eigen regel die begint met "- ".`;

/** Files with a category, their text read locally, search, summaries, and questions answered only from your own data. */
export class LibraryService {
  constructor(private readonly deps: { store: BrainStore; blobs: BlobStore; model: ModelProvider; now: () => Date; demo: boolean }) {}

  private get origin(): DataOrigin {
    return this.deps.demo ? 'demo' : 'user';
  }

  upload(input: { name: string; mime: string; data: Buffer; category?: LibraryCategory; tags?: string[]; detail?: string; meta?: Record<string, unknown> }): LibraryItem {
    const { store, blobs } = this.deps;
    const category = input.category ?? 'inbox';
    const extracted = extractText(input.name, input.mime, input.data);
    const title = this.freeTitle(input.name);
    const hash = blobs.put(input.data);
    try {
      const { entity, file } = store.transaction(() => {
        const entity = store.create({
          kind: 'source',
          title,
          status: 'active',
          tags: [...(input.tags ?? []), ...(this.deps.demo ? ['demo'] : [])],
          meta: { ...(input.meta ?? {}), category },
          source: { origin: this.origin, detail: input.detail ?? 'upload' },
        });
        const file = store.addFile({ entityId: entity.id, name: input.name, mime: input.mime, size: input.data.length, sha256: hash }, this.origin);
        store.putDocument<FileText>(FILE_TEXT, { id: file.id, entityId: entity.id, text: extracted.text, method: extracted.method, note: extracted.note });
        return { entity, file };
      });
      return this.item(store.get(entity.id)!, file);
    } catch (err) {
      if (!store.db.prepare('SELECT 1 FROM files WHERE sha256 = ?').get(hash)) blobs.delete(hash);
      throw err;
    }
  }

  list(query: { q?: string; category?: string; tag?: string; type?: string } = {}): LibraryItem[] {
    const words = query.q ? terms(query.q) : [];
    const items: (LibraryItem & { score: number })[] = [];
    for (const e of this.deps.store.find({ kind: 'source', limit: 1000 })) {
      if (query.category && categoryOf(e) !== query.category) continue;
      if (query.tag && !e.tags.includes(query.tag.toLowerCase())) continue;
      const file = this.deps.store.files(e.id)[0];
      if (query.type && TYPE_TEST[query.type] && !TYPE_TEST[query.type](file)) continue;
      const item = this.item(e, file);
      if (!words.length) {
        items.push({ ...item, score: 0 });
        continue;
      }
      const text = file ? (this.text(file.id)?.text ?? '') : e.content;
      const head = norm(`${e.title} ${e.tags.join(' ')} ${item.summary?.text ?? ''}`);
      const body = norm(text);
      let score = 0;
      for (const w of words) score += (head.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
      if (!score) continue;
      items.push({ ...item, score, snippet: snippet(text, words) });
    }
    return items.sort((a, b) => b.score - a.score || b.entity.updatedAt.localeCompare(a.entity.updatedAt)).map(({ score: _s, ...rest }) => rest);
  }

  get(id: string): LibraryItem & { preview: string } {
    const e = this.source(id);
    const file = this.deps.store.files(id)[0];
    const text = file ? (this.text(file.id)?.text ?? '') : e.content;
    return { ...this.item(e, file), preview: text.slice(0, 20_000) };
  }

  update(id: string, patch: { title?: string; category?: LibraryCategory; tags?: string[] }): LibraryItem {
    const e = this.source(id);
    this.deps.store.update(id, { ...(patch.title ? { title: patch.title } : {}), ...(patch.tags ? { tags: patch.tags } : {}), ...(patch.category ? { meta: { ...e.meta, category: patch.category } } : {}) }, this.origin);
    return this.item(this.deps.store.get(id)!, this.deps.store.files(id)[0]);
  }

  /** Permanent: the record, its file, its text and the bytes on disk. Only with confirm: true. */
  remove(id: string, confirm: boolean): void {
    if (!confirm) throw new LibraryError('Bevestig het verwijderen: dit kan niet ongedaan worden gemaakt.', 409);
    this.source(id);
    const { orphanedBlobs } = this.deps.store.deleteWithFiles(id, this.origin);
    for (const hash of orphanedBlobs) this.deps.blobs.delete(hash);
  }

  /** Called when a single file is deleted elsewhere. */
  forgetFile(fileId: string): void {
    this.deps.store.deleteDocument(FILE_TEXT, fileId);
  }

  async summarize(id: string): Promise<LibraryItem> {
    const e = this.source(id);
    const file = this.deps.store.files(id)[0];
    const text = file ? (this.text(file.id)?.text ?? '') : e.content;
    if (!text.trim()) throw new LibraryError('Van dit bestand is geen leesbare tekst, dus er valt niets samen te vatten.', 422);
    let generated: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      generated = await this.deps.model.generate({ tier: 'fast', system: SUMMARY_SYSTEM, prompt: `Vat dit bestand samen: "${e.title}"\n\n${text.slice(0, 60_000)}`, maxTokens: 1200 });
    } catch (err) {
      throw new LibraryError(`Het taalmodel kon geen samenvatting maken: ${(err as Error).message}`, 424);
    }
    const [body, facts = ''] = generated.text.split(/\n\s*Belangrijk:\s*\n?/i);
    const summary: LibrarySummary = {
      text: body.trim(),
      keyFacts: facts
        .split('\n')
        .map((l) => l.replace(/^\s*[-•*]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 5),
      origin: generated.demo ? 'demo' : 'model',
      model: generated.model,
      at: this.deps.now().toISOString(),
    };
    this.deps.store.update(id, { meta: { ...e.meta, summary } }, generated.demo ? 'demo' : 'model');
    return this.item(this.deps.store.get(id)!, file);
  }

  /** Saves what you chose as a memory, linked to the files it came from. */
  remember(text: string, sourceIds: string[] = []): BrainEntity {
    const clean = text.trim();
    if (!clean) throw new LibraryError('Er is niets om te onthouden.');
    const known = sourceIds.filter((id) => this.deps.store.get(id));
    const title = clean.length > 120 ? `${clean.slice(0, 117)}…` : clean;
    const existing = this.deps.store.findDuplicate('note', title);
    if (existing) return existing;
    return this.deps.store.create({
      kind: 'note',
      title,
      content: clean.length > 120 ? clean : '',
      tags: [MEMORY_TAG, ...(this.deps.demo ? ['demo'] : [])],
      relations: known.map((targetId) => ({ targetId, type: 'derived_from' as const })),
      source: { origin: this.origin, detail: 'opgeslagen als geheugen' },
    });
  }

  /** Your Brand files (and memories tagged "merk"), for audience, tone of voice and house style in content prompts. */
  brandContext(maxChars = 8000): BrandContext | undefined {
    const parts: string[] = [];
    const sources: BrandContext['sources'] = [];
    let used = 0;
    for (const e of this.deps.store.find({ kind: 'source', limit: 1000 })) {
      if (categoryOf(e) !== 'brand' || used >= maxChars) continue;
      const file = this.deps.store.files(e.id)[0];
      const text = (file ? (this.text(file.id)?.text ?? '') : e.content).trim();
      if (!text) continue;
      const piece = text.slice(0, Math.max(500, Math.floor((maxChars - used) / 2)));
      parts.push(`--- ${e.title} ---\n${piece}`);
      sources.push({ id: e.id, kind: 'source', title: e.title });
      used += piece.length;
    }
    for (const m of this.memories().filter((m) => m.tags.includes('merk'))) {
      if (used >= maxChars) break;
      const piece = [m.title, m.content].filter(Boolean).join('\n').slice(0, 600);
      parts.push(`--- geheugen: ${m.title.slice(0, 60)} ---\n${piece}`);
      sources.push({ id: m.id, kind: 'note', title: m.title });
      used += piece.length;
    }
    return sources.length ? { text: parts.join('\n\n').slice(0, maxChars), sources } : undefined;
  }

  /** Text of one file, to reuse existing content. */
  sourceText(id: string): { title: string; text: string } {
    const e = this.source(id);
    const file = this.deps.store.files(id)[0];
    const text = file ? (this.text(file.id)?.text ?? '') : e.content;
    if (!text.trim()) throw new LibraryError('Van dit bestand is geen leesbare tekst, dus het kan niet worden hergebruikt.', 422);
    return { title: e.title, text };
  }

  memories(): BrainEntity[] {
    return this.deps.store.find({ tag: MEMORY_TAG, limit: 1000 }).filter((e) => e.status !== 'archived');
  }

  /** Which pieces of your files and memory would be used, before anything is sent. */
  retrieve(question: string, category?: string, limit = 8): LibrarySource[] {
    const words = terms(question);
    if (!words.length) return [];
    const chunks: (Omit<LibrarySource, 'n'> & { score: number })[] = [];
    for (const e of this.deps.store.find({ kind: 'source', limit: 1000 })) {
      const cat = categoryOf(e);
      if (category ? cat !== category : cat === 'archive') continue;
      const file = this.deps.store.files(e.id)[0];
      const text = file ? (this.text(file.id)?.text ?? '') : e.content;
      const head = norm(e.title);
      for (const piece of split(text)) {
        const body = norm(piece);
        let score = 0;
        for (const w of words) score += (body.includes(w) ? 2 : 0) + (head.includes(w) ? 1 : 0);
        if (words.some((w) => body.includes(w))) chunks.push({ kind: 'file', entityId: e.id, fileId: file?.id, fileName: file?.name, title: e.title, category: cat, excerpt: piece, score });
      }
    }
    if (!category) {
      for (const m of this.memories()) {
        const body = norm(`${m.title} ${m.content}`);
        const score = words.reduce((s, w) => s + (body.includes(w) ? 2 : 0), 0);
        if (score) chunks.push({ kind: 'memory', entityId: m.id, title: m.title, excerpt: [m.title, m.content].filter(Boolean).join('\n').slice(0, 1500), score: score + 1 });
      }
    }
    return chunks
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ score: _s, ...c }, i) => ({ ...c, n: i + 1 }));
  }

  async ask(question: string, category?: string): Promise<LibraryAnswer> {
    const q = question.trim();
    if (q.length < 3) throw new LibraryError('Stel een vraag van minstens drie tekens.');
    const sent = this.retrieve(q, category);
    // Nothing matches: say so plainly, without a model and without sending anything.
    if (!sent.length) return { question: q, answer: NOT_FOUND, found: false, sources: [], sent: [], origin: 'memory' };
    let generated: Awaited<ReturnType<ModelProvider['generate']>>;
    try {
      generated = await this.deps.model.generate({
        tier: 'standard',
        system: ASK_SYSTEM,
        prompt: [`Vraag aan je bestanden: ${q}`, '', 'Bronnen:', ...sent.map((s) => `[${s.n}] ${s.kind === 'memory' ? 'geheugen' : 'bestand'} "${s.title}":\n${s.excerpt}`)].join('\n'),
        maxTokens: 1200,
      });
    } catch (err) {
      throw new LibraryError(`Het taalmodel kon de vraag niet beantwoorden: ${(err as Error).message}`, 424);
    }
    const answer = generated.text.trim();
    const notFound = answer.replace(/^\[DEMO DATA[^\]]*\]\s*/, '').startsWith(NOT_FOUND);
    const cited = new Set([...answer.matchAll(/\[(\d{1,2})\]/g)].map((m) => Number(m[1])));
    const sources = notFound ? [] : cited.size ? sent.filter((s) => cited.has(s.n)) : sent;
    return { question: q, answer, found: !notFound, sources, sent, origin: generated.demo ? 'demo' : 'model', model: generated.model };
  }

  // ---- internals ----

  private source(id: string): BrainEntity {
    const e = this.deps.store.get(id);
    if (!e || e.kind !== 'source') throw new LibraryError('Dit bestand bestaat niet meer.', 404);
    return e;
  }

  private text(fileId: string): FileText | undefined {
    return this.deps.store.getDocument<FileText>(FILE_TEXT, fileId);
  }

  private item(e: BrainEntity, file?: FileRecord): LibraryItem {
    const t = file ? this.text(file.id) : undefined;
    const text = file ? (t?.text ?? '') : e.content;
    return {
      entity: e,
      category: categoryOf(e),
      file,
      text: { readable: text.trim().length > 0, chars: text.length, method: t?.method ?? (file ? 'none' : 'text'), note: t?.note ?? (file && !t ? 'Toegevoegd voordat bestanden werden uitgelezen. Upload opnieuw om de tekst te lezen.' : undefined) },
      summary: (e.meta.summary as LibrarySummary | undefined) ?? undefined,
    };
  }

  /** Two uploads with the same name get "(2)", "(3)"… instead of an error. */
  private freeTitle(name: string): string {
    const base = name.slice(0, 280);
    if (!this.deps.store.findDuplicate('source', base)) return base;
    for (let i = 2; i < 1000; i++) {
      const t = `${base} (${i})`;
      if (!this.deps.store.findDuplicate('source', t)) return t;
    }
    return `${base} (${Date.now()})`;
  }
}

function split(text: string, size = 1200): string[] {
  const out: string[] = [];
  const paras = text.split(/\n{2,}/);
  let cur = '';
  for (const p of paras) {
    if ((cur + '\n\n' + p).length > size && cur) {
      out.push(cur);
      cur = p.slice(0, size * 2);
    } else cur = cur ? `${cur}\n\n${p}` : p.slice(0, size * 2);
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function snippet(text: string, words: string[]): string | undefined {
  const lower = norm(text);
  const at = Math.min(...words.map((w) => lower.indexOf(w)).filter((i) => i >= 0));
  if (!Number.isFinite(at)) return undefined;
  const start = Math.max(0, at - 80);
  return `${start ? '…' : ''}${text.slice(start, at + 160).replace(/\s+/g, ' ').trim()}…`;
}
