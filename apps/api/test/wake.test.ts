import { costKind } from '@sbos/types';
import { WakeService, wakeIn } from '../src/services/wake';
import { startServer } from './helpers';

const wav = (bytes = 40_000) => Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(bytes)]);
const service = (texts: string[], paused = false) => {
  const asked: string[][] = [];
  return { asked, s: new WakeService({ available: () => true, prepare: async () => undefined, hear: async (_w, langs) => (asked.push(langs), texts) }, () => paused) };
};

describe('wake words', () => {
  it.each(['Hey Jarvis', 'Hij Jarvis', 'Hé Jarvis', 'Jarvis', 'hey, jarvis!', 'Hoi Jarvis'])('hears "%s"', (t) => expect(wakeIn([t])).toEqual({ wake: 'hey', text: undefined }));
  it.each(['Wake up Jarvis', 'WK Jarvis', 'Week up, Jarvis', 'Wake up, Jarvis.'])('hears "%s"', (t) => expect(wakeIn([t]).wake).toBe('wakeup'));
  it.each(['Ik ga morgen naar de winkel', 'De service in de garage', 'Ik vroeg het aan Jarvis', 'Hij zegt dat het klopt', ''])('ignores "%s"', (t) => expect(wakeIn([t])).toEqual({}));
  it('keeps the question after the wake word, in Dutch', () => {
    expect(wakeIn(['Hé Jarvis, wat zie je op mijn scherm', 'Hey Jarvis Val old man'])).toEqual({ wake: 'hey', text: 'wat zie je op mijn scherm' });
  });
  it('hears it in the middle of other talk', () => expect(wakeIn(['en toen zei ze niks hé Jarvis wat zie je'])).toEqual({ wake: 'hey', text: 'wat zie je' }));
  it('uses the second language when the first missed it', () => expect(wakeIn(['Hé Jan', 'Hey Jarvis']).wake).toBe('hey'));
});

describe('WakeService', () => {
  it('gives nothing back about a sentence without a wake word', async () => {
    const { s } = service(['Mijn geheim is groot']);
    expect(await s.hear(wav(), false)).toEqual({});
    expect(await s.hear(wav(), true)).toEqual({ text: 'Mijn geheim is groot' });
  });
  it('takes half of the words after two claps, and only then', async () => {
    const { s } = service(['Eerst naar de familie', 'Play Garden Jarvis']);
    expect(await s.hear(wav(), false, true)).toEqual({ wake: 'wakeup' });
    expect(await s.hear(wav(), false)).toEqual({});
  });
  it('listens in two languages only for short sentences, and not at all while paused', async () => {
    const a = service(['x']);
    await a.s.hear(wav(), false);
    await a.s.hear(wav(250_000), false);
    await a.s.hear(wav(250_000), false, true);
    expect(a.asked).toEqual([['nl_NL', 'en_US'], ['nl_NL'], ['nl_NL', 'en_US']]);
    const b = service(['Hey Jarvis'], true);
    expect(await b.s.hear(wav(), false)).toEqual({});
    expect(b.asked).toEqual([]);
  });
  it('works over HTTP, is free, and refuses something that is no recording', async () => {
    const ctx = await startServer({}, { mode: 'live' });
    ctx.app.wake['reader' as never] = { available: () => true, prepare: async () => undefined, hear: async () => ['Hey Jarvis'] } as never;
    const post = (body: Buffer) => fetch(`${ctx.base}/api/wake/hear`, { method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: new Uint8Array(body) });
    expect(await (await post(wav())).json()).toEqual({ wake: 'hey' });
    expect((await post(Buffer.from('nope'))).status).toBe(400);
    expect(costKind('POST', '/api/wake/hear')).toBe('silent');
    await ctx.close();
  });
});
