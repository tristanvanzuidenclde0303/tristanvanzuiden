import { clock, cuesFromScript, cuesFromTranscript, parseClock, parseShorts, toSrt } from '../src/services/youtube';

const transcript = '[00:00] Welkom bij deze video over sparen.\n[00:12] Eerste tip: betaal jezelf eerst.\n[00:40] Tweede tip: automatiseer het.\n[01:15] Derde tip: kijk elk kwartaal terug.\n[02:00] Tot de volgende keer.';

describe('subtitles, made locally', () => {
  it('turns a timestamped transcript into SRT', () => {
    const cues = cuesFromTranscript(transcript);
    expect(cues).toHaveLength(5);
    expect(cues[1]).toMatchObject({ start: 12, end: 19, text: 'Eerste tip: betaal jezelf eerst.' });
    expect(toSrt(cues.slice(0, 1))).toBe('1\n00:00:00,000 --> 00:00:07,000\nWelkom bij deze video over sparen.\n');
  });
  it('estimates timing for a script without timestamps, and wraps long lines', () => {
    const cues = cuesFromScript('[intro] Hallo allemaal. Vandaag leg ik uit hoe je met een klein bedrag per maand toch een flinke buffer opbouwt.');
    expect(cues[0]).toMatchObject({ start: 0, text: 'Hallo allemaal.' });
    expect(cues[1].text).toContain('\n');
    expect(cues.every((c, i) => i === 0 || c.start === cues[i - 1].end)).toBe(true);
  });
  it('reads and writes clock times', () => {
    expect(parseClock('1:02:03')).toBe(3723);
    expect(parseClock('02:03,5')).toBe(123.5);
    expect(clock(75.9)).toBe('01:15');
  });
});

describe('Shorts from a long video', () => {
  it('keeps timestamps that are in the transcript and removes invented or too long ones', () => {
    const reply = `Hier: ${JSON.stringify([
      { title: 'Betaal jezelf eerst', start: '00:12', end: '00:40', hook: 'Doe dit vóór je boodschappen', script: '[0–2s] ...', why: 'sterkste tip' },
      { title: 'Verzonnen tijd', start: '05:00', end: '05:30', hook: 'x', script: 'y' },
      { title: 'Te lang', start: '00:00', end: '02:00', hook: 'x', script: 'y' },
      { title: '', hook: 'leeg', script: 'z' },
    ])}`;
    const { concepts, dropped, fixedTimes } = parseShorts(reply, transcript);
    expect(concepts.map((c) => [c.title, c.start, c.end])).toEqual([
      ['Betaal jezelf eerst', '00:12', '00:40'],
      ['Verzonnen tijd', undefined, undefined],
      ['Te lang', undefined, undefined],
    ]);
    expect({ dropped, fixedTimes }).toEqual({ dropped: 1, fixedTimes: 2 });
  });
  it('gives nothing back for output that is not JSON', () => {
    expect(parseShorts('Sorry, dat lukt niet.', transcript).concepts).toEqual([]);
  });
});
