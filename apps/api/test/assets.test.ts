import { commercialUse } from '@sbos/types';
import { startServer } from './helpers';

const base = { kind: 'image', source: 'own', rights: 'commercial', tags: ['#Brand', 'brand', ' logo '] };

describe('Asset Library', () => {
  it('keeps assets with their rights, tags and a file, and serves images inline but SVG only as a download', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const created = (await ctx.call('POST', '/api/assets', { ...base, name: 'Logo wit', kind: 'logo', maker: 'Ik', licence: 'eigen werk', project: 'Kanaal', date: '2026-12-01', status: 'ready' })).json;
    expect(created).toMatchObject({ name: 'Logo wit', kind: 'logo', rights: 'commercial', licenceVerified: false, tags: ['brand', 'logo'], status: 'ready' });

    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    const up = await fetch(`${ctx.base}/api/assets/${created.id}/file?name=logo.png&type=image/png`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(png) });
    expect((await up.json()).file).toMatchObject({ name: 'logo.png', mime: 'image/png', size: 11 });
    const inline = await fetch(`${ctx.base}/api/assets/${created.id}/file?inline=1`);
    expect(inline.headers.get('content-disposition')).toMatch(/^inline;/);
    expect(inline.headers.get('content-type')).toBe('image/png');

    const svg = await fetch(`${ctx.base}/api/assets/${created.id}/file?name=logo.svg&type=image/svg%2Bxml`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: '<svg onload="x()"/>' });
    expect(svg.status).toBe(200);
    const served = await fetch(`${ctx.base}/api/assets/${created.id}/file?inline=1`);
    expect(served.headers.get('content-type')).toBe('application/octet-stream');
    expect(served.headers.get('content-disposition')).toMatch(/^attachment;/);

    const html = await fetch(`${ctx.base}/api/assets/${created.id}/file?name=x.html&type=text/html`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: '<script>' });
    expect(html.status).toBe(415);

    expect((await ctx.call('DELETE', `/api/assets/${created.id}`)).json).toEqual({ deleted: true });
    expect((await ctx.call('GET', '/api/assets')).json).toEqual([]);
    await ctx.close();
  });

  it('never adds an image from the internet without a licence you checked', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const web = { ...base, name: 'Foto strand', source: 'internet' };
    expect((await ctx.call('POST', '/api/assets', web)).json.error).toMatch(/licentie en een link/);
    expect((await ctx.call('POST', '/api/assets', { ...web, licence: 'CC BY 4.0', downloadUrl: 'https://example.org/foto' })).json.error).toMatch(/Controleer eerst zelf de licentie/);
    expect((await ctx.call('POST', '/api/assets', { ...web, licence: 'CC BY 4.0', downloadUrl: 'https://example.org/foto', licenceVerified: true, rights: 'unknown' })).json.error).toMatch(/onbekende rechten/);
    const ok = (await ctx.call('POST', '/api/assets', { ...web, licence: 'CC BY 4.0', downloadUrl: 'https://example.org/foto', licenceVerified: true })).json;
    expect(ok.id).toBeTruthy();
    // Unchecking the licence later is refused as well.
    expect((await ctx.call('PATCH', `/api/assets/${ok.id}`, { licenceVerified: false })).status).toBe(400);
    await ctx.close();
  });

  it('warns whenever commercial use is not certain', () => {
    expect(commercialUse({ rights: 'commercial', licenceVerified: true, source: 'stock' })).toEqual({ safe: true });
    expect(commercialUse({ rights: 'commercial', licenceVerified: false, source: 'own' })).toEqual({ safe: true });
    expect(commercialUse({ rights: 'commercial', licenceVerified: false, source: 'stock' }).warning).toMatch(/nog niet door jou gecontroleerd/);
    expect(commercialUse({ rights: 'editorial', licenceVerified: true, source: 'stock' }).warning).toMatch(/Alleen redactioneel/);
    expect(commercialUse({ rights: 'restricted', licenceVerified: true, source: 'stock' }).safe).toBe(false);
    expect(commercialUse({ rights: 'unknown', licenceVerified: false, source: 'own' }).warning).toMatch(/Rechten onbekend/);
    expect(commercialUse({ rights: 'known', licenceVerified: true, source: 'client' }).safe).toBe(false);
  });
});

describe('saved research sources', () => {
  it('saves a page without sending anything, and asks approval before summarising it', async () => {
    const ctx = await startServer({}, { mode: 'demo' });
    const saved = (await ctx.call('POST', '/api/research-sources', { url: 'https://example.org/artikel', title: 'Artikel over sparen', sourceDate: 'maart 2026' })).json;
    expect(saved).toMatchObject({ url: 'https://example.org/artikel', title: 'Artikel over sparen', tags: [] });
    expect((await ctx.call('POST', '/api/research-sources', { url: 'https://example.org/artikel', title: 'dubbel' })).status).toBe(409);
    expect((await ctx.call('POST', '/api/research-sources', { url: 'javascript:alert(1)', title: 'x' })).status).toBe(400);
    expect((await ctx.call('GET', '/api/approvals?status=pending')).json).toEqual([]);

    const asked = (await ctx.call('POST', `/api/research-sources/${saved.id}/summarize`, {})).json;
    expect(asked.status).toBe('pending_approval');
    const approval = (await ctx.call('GET', '/api/approvals?status=pending')).json[0];
    expect(approval).toMatchObject({ toolName: 'web.search' });
    expect(approval.input).toMatchObject({ purpose: 'source_summary' });

    await ctx.call('POST', `/api/approvals/${approval.id}/approve`, {});
    const report = (await ctx.call('GET', '/api/research')).json[0];
    expect(report).toMatchObject({ purpose: 'source_summary', origin: 'demo', summary: expect.stringContaining('DEMO DATA'), insights: expect.any(Array), contradictions: expect.any(Array), nextSteps: expect.any(Array) });
    expect(report.sources[0].pageAge).toMatch(/DEMO DATA/);
    expect((await ctx.call('GET', '/api/research-sources')).json[0].summaryReportId).toBe(report.id);
    await ctx.close();
  });
});
