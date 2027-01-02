import { MockModelProvider } from '@sbos/providers';
import { ContentStateError, createDraft, formatFromText, parseStructure, reviseDraft } from '../src';

const now = new Date('2026-12-17T09:00:00Z');
const model = new MockModelProvider();
const brief = { idea: 'Second Brain OS', goal: 'Bekendheid', audience: 'Makers', style: 'Direct', format: 'linkedin_post' as const };

describe('content structure', () => {
  it('reads slides, hooks, threads and newsletter subjects', () => {
    expect(parseStructure('carousel', 'Slide 1: Hook\nSlide 2: Inzicht\n**Slide 3:** Vraag')).toEqual({
      type: 'slides',
      slides: [
        { n: 1, text: 'Hook' },
        { n: 2, text: 'Inzicht' },
        { n: 3, text: 'Vraag' },
      ],
    });
    expect(parseStructure('hooks', 'Intro\n1. Eerste\n2) "Tweede"\n3. Derde')).toEqual({ type: 'hooks', hooks: ['Eerste', 'Tweede', 'Derde'] });
    expect(parseStructure('x_post', '1/ Eerst\n2/ Daarna')).toEqual({ type: 'thread', posts: [{ text: 'Eerst', chars: 5 }, { text: 'Daarna', chars: 6 }] });
    expect(parseStructure('x_post', 'x'.repeat(300))).toMatchObject({ posts: [{ chars: 300 }] });
    expect(parseStructure('newsletter', 'Onderwerp: Nieuws\nPreheader: Kort\n\nHoi')).toEqual({ type: 'newsletter', subject: 'Nieuws', preheader: 'Kort' });
    expect(parseStructure('carousel', 'Gewoon tekst')).toBeUndefined();
    expect(parseStructure('linkedin_post', 'Slide 1: a\nSlide 2: b')).toBeUndefined();
  });

  it('reads calendar rows from a Markdown table and maps formats', () => {
    const table = '| Datum | Kanaal | Onderwerp | Format | Doel |\n|---|---|---|---|---|\n| Ma | LinkedIn | Lancering | LinkedIn-post | Bekendheid |\n| Wo | Instagram | Achter de schermen | Reel | Volgers |\n| Vr | X | Les | onbekend | |';
    expect(parseStructure('content_calendar', table)).toEqual({
      type: 'calendar',
      items: [
        { date: 'Ma', channel: 'LinkedIn', topic: 'Lancering', format: 'linkedin_post', goal: 'Bekendheid' },
        { date: 'Wo', channel: 'Instagram', topic: 'Achter de schermen', format: 'script', goal: 'Volgers' },
        { date: 'Vr', channel: 'X', topic: 'Les', format: 'x_post', goal: undefined },
      ],
    });
    expect(formatFromText('Carrousel')).toBe('carousel');
    expect(formatFromText('???', 'Mail')).toBeUndefined();
  });
});

describe('content versions', () => {
  it('stores the brief, kind and structure per version', async () => {
    const draft = await createDraft({ ...brief, format: 'carousel' }, model, now, { sources: [{ id: 'p1', kind: 'project', title: 'SBOS' }] });
    expect(draft.sources).toEqual([{ id: 'p1', kind: 'project', title: 'SBOS' }]);
    expect(draft.versions[0]).toMatchObject({ kind: 'generated', brief: { format: 'carousel' }, source: { origin: 'demo' }, structure: { type: 'slides' } });
    expect(draft.versions[0].text).toMatch(/^\[DEMO DATA/);
  });

  it('adds versions for feedback, a new brief and your own text', async () => {
    let draft = await createDraft(brief, model, now);
    draft = await reviseDraft(draft, { brief: { audience: 'Studenten', goal: 'Bekendheid' } }, model, now);
    expect(draft.brief.audience).toBe('Studenten');
    expect(draft.versions[1]).toMatchObject({ kind: 'brief_change', brief: { audience: 'Studenten' } });
    expect(draft.versions[1].rationale).toMatch(/^Aangepast: doelgroep → "Studenten"\./);
    expect(draft.versions[0].brief?.audience).toBe('Makers');

    draft = await reviseDraft(draft, { feedback: 'korter' }, model, now);
    expect(draft.versions[2]).toMatchObject({ kind: 'revision', feedback: 'korter' });

    draft = await reviseDraft({ ...draft, status: 'approved' }, { text: 'Mijn eigen tekst' }, model, now);
    expect(draft.versions[3]).toMatchObject({ kind: 'manual', text: 'Mijn eigen tekst', source: { origin: 'user' } });
    expect(draft.status).toBe('draft');

    await expect(reviseDraft(draft, { brief: { audience: 'Studenten' } }, model, now)).rejects.toThrow(ContentStateError);
    await expect(reviseDraft({ ...draft, status: 'awaiting_approval' }, { feedback: 'anders' }, model, now)).rejects.toThrow(/wacht op goedkeuring/);
  });
});
