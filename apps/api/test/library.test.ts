import { deflateRawSync, deflateSync } from 'node:zlib';
import { extractText } from '../src/services/extract';
import { startServer } from './helpers';

type Ctx = Awaited<ReturnType<typeof startServer>>;

function pdf(lines: string[]): Buffer {
  const content = `BT /F1 12 Tf 72 720 Td ${lines.map((l, i) => `${i ? 'T* ' : ''}(${l.replace(/[()\\]/g, (c) => `\\${c}`)}) Tj`).join(' ')} ET`;
  const stream = deflateSync(Buffer.from(content, 'latin1'));
  return Buffer.concat([Buffer.from(`%PDF-1.4\n1 0 obj << /Length ${stream.length} /Filter /FlateDecode >>\nstream\n`, 'latin1'), stream, Buffer.from('\nendstream\nendobj\n%%EOF', 'latin1')]);
}

function docx(paragraphs: string[]): Buffer {
  const xml = Buffer.from(`<?xml version="1.0"?><w:document><w:body>${paragraphs.map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`).join('')}</w:body></w:document>`);
  const data = deflateRawSync(xml);
  const name = Buffer.from('word/document.xml');
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(data.length, 18);
  local.writeUInt32LE(xml.length, 22);
  local.writeUInt16LE(name.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt32LE(xml.length, 24);
  central.writeUInt16LE(name.length, 28);
  central.writeUInt32LE(0, 42);
  const cdStart = local.length + name.length + data.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + name.length, 12);
  end.writeUInt32LE(cdStart, 16);
  return Buffer.concat([local, name, data, central, name, end]);
}

const upload = async (ctx: Ctx, name: string, body: Buffer | string, type: string, extra = '') => {
  const res = await fetch(`${ctx.base}/api/library/upload?name=${encodeURIComponent(name)}&type=${encodeURIComponent(type)}${extra}`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: typeof body === "string" ? body : new Uint8Array(body) });
  return { status: res.status, json: await res.json() };
};

describe('reading text from files, locally', () => {
  it('text, PDF and Word; images and unreadable output give a clear note instead of text', () => {
    expect(extractText('notes.md', 'text/markdown', Buffer.from('# Merk\nOnze kleur is groen.')).text).toMatch(/kleur is groen/);
    expect(extractText('rapport.pdf', 'application/pdf', pdf(['Omzet stijgt in Q3', 'Kosten (vast) dalen'])).text).toBe('Omzet stijgt in Q3\nKosten (vast) dalen');
    expect(extractText('brief.docx', 'application/octet-stream', docx(['Beste klant,', 'De levering is op 12 januari.'])).text).toBe('Beste klant,\nDe levering is op 12 januari.');
    expect(extractText('foto.png', 'image/png', Buffer.from([0x89, 0x50]))).toMatchObject({ text: '', method: 'none', note: expect.stringMatching(/afbeelding/) });
    expect(extractText('scan.pdf', 'application/pdf', Buffer.from('%PDF-1.4 geen tekst'))).toMatchObject({ text: '', note: expect.stringMatching(/scan/) });
    expect(extractText('kapot.txt', 'text/plain', Buffer.from(Array.from({ length: 400 }, (_, i) => (i * 37) % 32)))).toMatchObject({ text: '' });
  });
});

describe('library', () => {
  it('upload with a category, search with a snippet, filter, tag, view and download', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const brand = await upload(ctx, 'huisstijl.md', '# Huisstijl\n\nOnze hoofdkleur is groen (#0a7). Lettertype: Inter.', 'text/markdown', '&category=brand&tags=merk');
    expect(brand.status).toBe(200);
    expect(brand.json).toMatchObject({ category: 'brand', entity: { kind: 'source', tags: ['merk'] }, text: { readable: true, method: 'text' } });
    await upload(ctx, 'strategie.txt', 'Breakout-strategie: koop boven de weerstand.', 'text/plain', '&category=trading');
    const again = await upload(ctx, 'huisstijl.md', 'tweede versie', 'text/markdown');
    expect(again.json.entity.title).toBe('huisstijl.md (2)');

    const hits = (await ctx.call('GET', '/api/library?q=hoofdkleur')).json;
    expect(hits).toHaveLength(1);
    expect(hits[0].snippet).toMatch(/hoofdkleur is groen/);
    expect((await ctx.call('GET', '/api/library?category=trading')).json.map((i: { entity: { title: string } }) => i.entity.title)).toEqual(['strategie.txt']);
    expect((await ctx.call('GET', '/api/library?tag=merk')).json).toHaveLength(1);
    expect((await ctx.call('GET', '/api/library?category=bestaatniet')).status).toBe(400);

    const tagged = (await ctx.call('PATCH', `/api/library/${brand.json.entity.id}`, { tags: ['merk', 'kleuren'], category: 'knowledge' })).json;
    expect(tagged).toMatchObject({ category: 'knowledge', entity: { tags: ['merk', 'kleuren'] } });
    expect((await ctx.call('GET', `/api/library/${brand.json.entity.id}`)).json.preview).toMatch(/Lettertype: Inter/);

    const dl = await fetch(`${ctx.base}/api/files/${brand.json.file.id}`);
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(await dl.text()).toMatch(/hoofdkleur/);
    await ctx.close();
  });

  it('deleting needs confirmation and then removes record, file, text and bytes', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    const item = (await upload(ctx, 'weg.txt', 'tijdelijk', 'text/plain')).json;
    const refused = await ctx.call('POST', `/api/library/${item.entity.id}/delete`, {});
    expect(refused.status).toBe(409);
    expect((await ctx.call('GET', `/api/library/${item.entity.id}`)).status).toBe(200);
    expect((await ctx.call('POST', `/api/library/${item.entity.id}/delete`, { confirm: true })).json).toEqual({ deleted: true });
    expect((await ctx.call('GET', `/api/library/${item.entity.id}`)).status).toBe(404);
    expect((await fetch(`${ctx.base}/api/files/${item.file.id}`)).status).toBe(404);
    expect(ctx.app.store.getDocument('file_text', item.file.id)).toBeUndefined();
    expect(ctx.app.blobs.has(item.file.sha256)).toBe(false);

    // Deleting the record through the general item list also removes its text.
    const other = (await upload(ctx, 'ook.txt', 'ook weg', 'text/plain')).json;
    await ctx.call('DELETE', `/api/entities/${other.entity.id}`);
    expect(ctx.app.store.getDocument('file_text', other.file.id)).toBeUndefined();
    await ctx.close();
  });

  it('a question nothing in your files matches is answered plainly, without a model and without sending anything', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    await upload(ctx, 'huisstijl.md', 'Onze hoofdkleur is groen.', 'text/markdown');
    const answer = (await ctx.call('POST', '/api/library/ask', { question: 'Wat is de btw op fietsen?' })).json;
    expect(answer).toEqual({ question: 'Wat is de btw op fietsen?', answer: 'Dit staat niet in je bestanden.', found: false, sources: [], sent: [], origin: 'memory' });
    // With a match but no model in Live Mode, it says the model is the problem.
    const res = await ctx.call('POST', '/api/library/ask', { question: 'Wat is onze hoofdkleur?' });
    expect(res.status).toBe(424);
    await ctx.close();
  });

  it('answers cite the files used; archive is left out unless asked; memories count as sources', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const brand = (await upload(ctx, 'huisstijl.md', 'Onze hoofdkleur is groen.', 'text/markdown', '&category=brand')).json;
    await upload(ctx, 'oud.md', 'Vroeger was de hoofdkleur rood.', 'text/markdown', '&category=archive');
    const preview = (await ctx.call('POST', '/api/library/retrieve', { question: 'Wat is onze hoofdkleur?' })).json;
    expect(preview.map((s: { title: string }) => s.title)).toEqual(['huisstijl.md']);

    const answer = (await ctx.call('POST', '/api/library/ask', { question: 'Wat is onze hoofdkleur?' })).json;
    expect(answer).toMatchObject({ found: true, origin: 'demo', sources: [{ n: 1, kind: 'file', title: 'huisstijl.md', category: 'brand', fileId: brand.file.id }] });
    expect(answer.answer).toMatch(/^\[DEMO DATA.*hoofdkleur is groen.*\[1\]/);

    const memory = (await ctx.call('POST', '/api/library/remember', { text: 'Hoofdkleur van het merk is groen', sourceIds: [brand.entity.id] })).json;
    expect(memory).toMatchObject({ kind: 'note', tags: ['geheugen', 'demo'], relations: [{ targetId: brand.entity.id, type: 'derived_from' }] });
    expect((await ctx.call('GET', '/api/library/memories')).json).toHaveLength(1);
    const withMemory = (await ctx.call('POST', '/api/library/retrieve', { question: 'merk hoofdkleur' })).json;
    expect(withMemory.map((s: { kind: string }) => s.kind).sort()).toEqual(['file', 'memory']);
    await ctx.close();
  });

  it('summary with key facts, labelled by origin; unreadable files say why', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const doc = (await upload(ctx, 'plan.txt', 'Het plan is om in maart te lanceren.', 'text/plain')).json;
    const summarized = (await ctx.call('POST', `/api/library/${doc.entity.id}/summarize`)).json;
    expect(summarized.summary).toMatchObject({ origin: 'demo', keyFacts: ['DEMO DATA: eerste belangrijke punt', 'DEMO DATA: tweede belangrijke punt'] });
    const image = (await upload(ctx, 'logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png')).json;
    expect(image.text).toMatchObject({ readable: false, note: expect.stringMatching(/afbeelding/) });
    expect((await ctx.call('POST', `/api/library/${image.entity.id}/summarize`)).status).toBe(422);
    await ctx.close();
  });
});
