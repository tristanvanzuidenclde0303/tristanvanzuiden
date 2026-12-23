import type { GenerateRequest } from '@sbos/providers';
import { costKind, type IctView, type ScreenLine } from '@sbos/types';
import { createApp } from '../src/app';
import { calm, imageTokens, SCREEN } from '../src/services/screenCopilot';
import { findSensitive } from '../src/services/privacyGuard';
import { startServer } from './helpers';

const line = (text: string, y = 0.1, x = 0.1): ScreenLine => ({ text, confidence: 1, x, y, w: 0.2, h: 0.02 });
/** Only the header counts here: the text comes from the fake reader. */
const png = (width = 1400, height = 900, salt = 0) => {
  const b = Buffer.alloc(64, salt);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
};
const DOC = [line('Projectplan 2027'), line('Hoofdstuk 1', 0.2), line('De planning loopt twee weken uit', 0.3)];
const CHART = [line('TradingView'), line('NAS100USD', 0.2), line('15m', 0.3), line('Watchlist', 0.4)];
const NAMES = { fast: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', deep: 'claude-opus-5-5' };

function setup(lines: ScreenLine[], answer: object | string = { answer: 'Dit is een projectplan.' }) {
  let time = Date.parse('2026-12-23T10:00:00Z');
  const asked: GenerateRequest[] = [];
  const screenLines = { now: lines };
  const model = {
    id: 'anthropic',
    models: NAMES,
    check: async () => ({ state: 'connected', detail: '' }),
    generate: async (r: GenerateRequest) => (asked.push(r), { text: typeof answer === 'string' ? answer : JSON.stringify(answer), model: NAMES.standard, usage: { inputTokens: 2000, outputTokens: 300 } }),
  };
  const app = createApp({ env: {}, mode: 'live', dbPath: ':memory:', now: () => new Date(time), providers: { model: model as never }, textReader: { available: () => true, read: async () => screenLines.now } });
  return { app, s: app.screen, asked, screenLines, later: (min: number) => (time += min * 60_000) };
}
const ask = (sessionId: string, imageId: string, question = 'Wat zie je?', consent: 'clean' | 'once' = 'clean') => ({ sessionId, imageId, question, consent, style: 'short' as const });

describe('Privacy Guard', () => {
  it('finds secrets and personal data, and the value next to or below a label', () => {
    const kinds = (...l: ScreenLine[]) => findSensitive(l).map((f) => f.kind).sort();
    expect(kinds(line(`sk-${'ant'}-api03-FAKEfakeFAKEfake1234`))).toContain('key');
    expect(kinds(line('Mail: jan@example.com'))).toEqual(['email']);
    expect(kinds(line('Bel 06 12345678'))).toEqual(['phone']);
    expect(kinds(line('NL91 ABNA 0417 1643 00'))).toContain('iban');
    expect(kinds(line('4111 1111 1111 1111'))).toEqual(['card']);
    expect(kinds(line('DEMO1234567'))).toEqual(['account']);
    expect(kinds(line('WhatsApp'))).toEqual(['message']);
    expect(findSensitive([line('Wachtwoord'), line('Geheim!23', 0.13)])[0].boxes).toHaveLength(2);
    expect(findSensitive([line('Password'), line('hunter2', 0.1, 0.35)])[0].boxes).toHaveLength(2);
  });
  it('leaves ordinary text and prices alone', () => {
    expect(findSensitive([line('NAS100USD 21.345,50'), line('De planning loopt twee weken uit', 0.3), line('Volume 1 234 567', 0.5), line('1234 5678 9012 3456', 0.7)])).toEqual([]);
  });
});

describe('Screen Copilot sessions', () => {
  it('takes one screenshot, reads it here and sends nothing by itself', async () => {
    const { app, s, asked } = setup(DOC);
    const ses = s.start({ mode: 'shot', minutes: 15 });
    const read = await s.read(ses.id, png());
    expect(read.lines).toHaveLength(3);
    expect(read.findings).toEqual([]);
    await expect(s.read(ses.id, png())).rejects.toThrow(/één screenshot/);
    expect(asked).toHaveLength(0);
    expect(JSON.stringify(app.store.listDocuments(SCREEN, 10))).not.toContain('Hoofdstuk');
    app.close();
  });

  it('answers about the picture, logs the costs and then forgets the picture', async () => {
    const { app, s, asked } = setup(DOC, { answer: 'Dit is een projectplan.', doing: 'Je leest een plan.', points: ['a', 'b', 'c', 'd'] });
    const ses = s.start({ mode: 'session', minutes: 15 });
    const { imageId } = await s.read(ses.id, png());
    const a = await s.ask(ask(ses.id, imageId));
    expect(a).toMatchObject({ answer: 'Dit is een projectplan.', doing: 'Je leest een plan.', points: ['a', 'b', 'c'] });
    expect(a.trading).toBeUndefined();
    expect(asked[0].image!.tokens).toBe(imageTokens(1400, 900));
    const o = s.overview();
    expect(o.sessions[0]).toMatchObject({ shots: 1, images: 'nooit bewaard', connector: expect.stringContaining('Claude') });
    expect(o.sessions[0].costUsd).toBeGreaterThan(0);
    expect(o.agents.find((x) => x.name === 'Work Copilot Agent')!.costTodayUsd).toBeCloseTo(a.costUsd);
    await expect(s.ask(ask(ses.id, imageId))).rejects.toThrow(/gewist/);
    app.close();
  });

  it('holds back a picture with sensitive data until it is masked or you say once', async () => {
    const { app, s, asked, screenLines } = setup([...DOC, line('jan@example.com', 0.6)]);
    const ses = s.start({ mode: 'session', minutes: 15 });
    const first = await s.read(ses.id, png());
    await expect(s.ask(ask(ses.id, first.imageId))).rejects.toThrow(/e-mailadres.*niets verstuurd/);
    expect(() => s.keep(ses.id, first.imageId, 1)).toThrow(/Maskeer/);
    expect(asked).toHaveLength(0);
    screenLines.now = DOC;
    const masked = await s.read(ses.id, png(), first.imageId);
    await expect(s.ask(ask(ses.id, first.imageId, 'x', 'once'))).rejects.toThrow(/gewist/);
    await s.ask(ask(ses.id, masked.imageId));
    expect(asked).toHaveLength(1);
    expect(s.overview().sessions[0].shots).toBe(1);
    app.close();
  });

  it('looks again which app is open in an ordinary session', async () => {
    const { app, s, screenLines } = setup(CHART);
    const ses = s.start({ mode: 'session', minutes: 15 });
    expect(await s.read(ses.id, png())).toMatchObject({ app: 'TradingView', market: 'NAS100USD', trading: true });
    screenLines.now = DOC;
    expect(await s.read(ses.id, png())).toMatchObject({ app: undefined, trading: false });
    app.close();
  });

  it('pauses, resumes, stops, and ends when the time is over', async () => {
    const { app, s, later } = setup(DOC);
    const ses = s.start({ mode: 'focus', app: 'Excel', minutes: 15 });
    const { imageId } = await s.read(ses.id, png());
    s.pause(ses.id, true);
    await expect(s.read(ses.id, png())).rejects.toThrow(/pauze/);
    s.pause(ses.id, false);
    await expect(s.ask(ask(ses.id, imageId))).rejects.toThrow(/gewist/);
    s.stop(ses.id, 'Gestopt met de sneltoets.');
    await expect(s.read(ses.id, png())).rejects.toThrow(/sneltoets/);
    const two = s.start({ mode: 'session', minutes: 15 });
    later(16);
    await expect(s.read(two.id, png())).rejects.toThrow(/tijd is om/);
    expect(() => s.start({ mode: 'session', minutes: null })).toThrow(/Bevestig/);
    expect(s.start({ mode: 'session', minutes: null, confirmUnlimited: true }).endsAt).toBeUndefined();
    app.close();
  });

  it('does nothing while the global pause is on', async () => {
    const { app, s } = setup(DOC);
    const ses = s.start({ mode: 'session', minutes: 15 });
    app.usage.setPaused(true);
    expect(() => s.start({ mode: 'shot', minutes: 15 })).toThrow(/pauze/);
    await expect(s.read(ses.id, png())).rejects.toThrow(/pauze/);
    app.close();
  });

  it('keeps a picture only when asked, and removes it after the chosen time', async () => {
    const { app, s, later } = setup(DOC);
    const ses = s.start({ mode: 'session', minutes: 60 });
    const { imageId } = await s.read(ses.id, png());
    s.keep(ses.id, imageId, 1);
    expect(s.kept(ses.id)).toHaveLength(64);
    later(61);
    expect(() => s.kept(ses.id)).toThrow(/geen bewaard beeld/);
    expect(s.overview().sessions[0].images).toBe('verwijderd');
    app.close();
  });
});

describe('trading: analysis only', () => {
  const ict = (over: object = {}): IctView => ({ markets: [{ instrument: 'NAS100USD', timeframe: 2, price: 21000, at: '2026-12-23T09:58:00Z', trends: [{ timeframe: 240, direction: 1 }], steps: [1, 1, 1, 0, 0].map((m, i) => ({ label: `regel ${i + 1}`, met: !!m })), ...over }] }) as never;

  it('takes the number of rules from official prices, whatever the model claims', async () => {
    const { app, s } = setup(CHART, { answer: 'De trend wijst omhoog. Koop nu! Dit is gegarandeerde winst.', market: 'NAS100USD', trend: 'Omhoog', risks: ['Dit gaat zeker stijgen.'] });
    Object.assign(s['deps'].trading, { ict: async () => ict(), overview: () => ({ ...app.tradingBot.overview([]), source: { state: 'on', label: 'Test' } }) });
    const ses = s.start({ mode: 'focus', app: 'TradingView', minutes: 15 });
    const a = await s.ask(ask(ses.id, (await s.read(ses.id, png())).imageId, 'Is er een setup?'));
    expect(a.trading!.setup).toMatch(/3 van de 5 voorwaarden.*nog niet bevestigd.*regel 4/);
    expect(a.trading!.status).toBe('Status: alleen analyse, geen order. Echte orders zijn uitgeschakeld.');
    expect(a.answer).toContain('De trend wijst omhoog.');
    expect(JSON.stringify(a)).not.toMatch(/Koop nu|gegarandeerde winst|zeker stijgen/);
    expect(app.store.listDocuments('trading_trades', 5)).toHaveLength(0);
    app.close();
  });

  it('gives no conclusion without official prices', async () => {
    const { app, s } = setup(CHART, { answer: 'Een stijgende grafiek.', market: 'NAS100USD' });
    Object.assign(s['deps'].trading, { overview: () => ({ ...app.tradingBot.overview([]), source: { state: 'off', label: 'Geen' } }) });
    expect((await s.market()).setups).toEqual([]);
    const ses = s.start({ mode: 'focus', minutes: 15 });
    const a = await s.ask(ask(ses.id, (await s.read(ses.id, png())).imageId));
    expect(a.trading!.setup).toMatch(/Geen betrouwbare conclusie/);
    app.close();
  });

  it('takes out orders and promises, and keeps warnings', () => {
    expect(calm('Verkoop nu direct. Er is geen gegarandeerde winst.')).toBe('(Weggelaten: dit klonk als een opdracht of belofte.) Er is geen gegarandeerde winst.');
  });
});

describe('Screen Copilot over HTTP', () => {
  it('shows the costs before anything is sent, and has no route that clicks, types or trades', async () => {
    const asked: GenerateRequest[] = [];
    const model = { id: 'anthropic', models: NAMES, check: async () => ({ state: 'connected', detail: '' }), generate: async (r: GenerateRequest) => (asked.push(r), { text: '{"answer":"ok"}', model: NAMES.standard, usage: { inputTokens: 1, outputTokens: 1 } }) };
    const ctx = await startServer({}, { mode: 'live', providers: { model: model as never } });
    ctx.app.screen['deps'].reader = { available: () => true, read: async () => DOC };
    const ses = (await ctx.call('POST', '/api/screen/sessions', { mode: 'shot' })).json;
    const read = await (await fetch(`${ctx.base}/api/screen/sessions/${ses.id}/read`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(png()) })).json();
    const body = ask(ses.id, read.imageId);
    const first = await ctx.call('POST', '/api/screen/ask', body);
    expect(first.status).toBe(428);
    expect(first.json.cost.high).toBeGreaterThan(first.json.cost.low);
    expect(asked).toHaveLength(0);
    const second = await ctx.call('POST', '/api/screen/ask', body, { 'x-cost-ok': String(first.json.cost.high) });
    expect(second).toMatchObject({ status: 200, json: { answer: 'ok' } });
    expect(costKind('POST', '/api/screen/ask')).toBe('paid');
    await ctx.close();
  });
});
