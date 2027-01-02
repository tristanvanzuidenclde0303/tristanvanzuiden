import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { PushToTalk } from '../src/voice/PushToTalk';
import { BrowserVoiceProvider, speechChunks, pickVoice, MIC_DENIED } from '../src/voice/BrowserVoiceProvider';
import type { ListenHandlers, VoiceProvider } from '../src/voice/VoiceProvider';
import { speechIsUnclear } from '@sbos/types';

function mockFetch(handler: (url: string, init?: RequestInit) => unknown) {
  const calls: { url: string; body?: Record<string, unknown> }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const body = handler(url, init);
      return new Response(body === undefined ? null : JSON.stringify(body), { status: body === undefined ? 204 : 200 });
    }),
  );
  return calls;
}

/** A fake real-microphone provider: the test decides what was heard. */
function fakeMic(opts: { prepare?: VoiceProvider['prepare']; heard?: string; confidence?: number } = {}) {
  let handlers: ListenHandlers | undefined;
  const spoken: string[] = [];
  const p: VoiceProvider & { spoken: string[]; listening: () => boolean } = {
    id: 'browser',
    label: 'test',
    privacyNote: 'Alleen tijdens het ingedrukt houden.',
    demo: false,
    isSupported: () => true,
    prepare: opts.prepare,
    startListening: (h) => void (handlers = h),
    stopListening: () => {
      const h = handlers;
      handlers = undefined;
      h?.onFinal(opts.heard ?? 'zoek mijn notities over sparen', { confidence: opts.confidence ?? 0.95 });
    },
    speak: (t, end) => (spoken.push(t), end()),
    stopSpeaking: () => undefined,
    spoken,
    listening: () => !!handlers,
  };
  return p;
}

const press = async (key = false) => {
  const mic = screen.getByRole('button', { name: /Ingedrukt houden/ });
  await act(async () => (key ? fireEvent.keyDown(mic, { key: ' ' }) : fireEvent.pointerDown(mic, { pointerId: 1, button: 0 })));
  return mic;
};
const releaseMic = async (mic: HTMLElement, key = false) => {
  await act(async () => (key ? fireEvent.keyUp(mic, { key: ' ' }) : fireEvent.pointerUp(mic, { pointerId: 1 })));
};

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('speech clarity rule', () => {
  it('marks low confidence or one-word speech as unclear unless edited or checked', () => {
    expect(speechIsUnclear('stuur de mail naar Sanne', { confidence: 0.5, edited: false })).toBe(true);
    expect(speechIsUnclear('publiceer', { confidence: 0.99, edited: false })).toBe(true);
    expect(speechIsUnclear('stuur de mail naar Sanne', { confidence: 0.9, edited: false })).toBe(false);
    expect(speechIsUnclear('stuur de mail naar Sanne', { edited: false })).toBe(false);
    expect(speechIsUnclear('stuur de mail naar Sanne', { confidence: 0.5, edited: true })).toBe(false);
    expect(speechIsUnclear('stuur de mail naar Sanne', { confidence: 0.5, edited: false, checked: true })).toBe(false);
  });
});

describe('push-to-talk review', () => {
  it('listens only while held, then shows an editable transcript; Bevestigen sends the edited text', async () => {
    const calls = mockFetch((url) => (url === '/api/command' ? { run: { id: 'r', result: { origin: 'memory' } }, reply: 'Drie notities gevonden.', needsConfirmation: false } : []));
    const mic = fakeMic();
    render(<PushToTalk provider={mic} />);
    expect(mic.listening()).toBe(false);
    const btn = await press();
    expect(mic.listening()).toBe(true);
    await releaseMic(btn);
    expect(mic.listening()).toBe(false);
    const box = screen.getByRole('textbox', { name: /Wat ik hoorde/ });
    expect(box).toHaveValue('zoek mijn notities over sparen');
    expect(calls.some((c) => c.url === '/api/command')).toBe(false);
    fireEvent.change(box, { target: { value: 'zoek mijn notities over beleggen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    expect(await screen.findByText('Drie notities gevonden.')).toBeInTheDocument();
    expect(calls.find((c) => c.url === '/api/command')?.body).toMatchObject({ text: 'zoek mijn notities over beleggen', speech: { edited: true } });
  });

  it('works with the keyboard: Space held records, Enter confirms, Escape cancels', async () => {
    const calls = mockFetch((url) => (url === '/api/command' ? { run: { id: 'r' }, reply: 'Oké.', needsConfirmation: false } : []));
    render(<PushToTalk provider={fakeMic()} />);
    let btn = await press(true);
    expect(screen.getByText('Opname loopt')).toBeInTheDocument();
    await releaseMic(btn, true);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(calls.some((c) => c.url === '/api/command')).toBe(false);
    btn = await press(true);
    await releaseMic(btn, true);
    await act(async () => void fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' }));
    expect(await screen.findByText('Oké.')).toBeInTheDocument();
  });

  it('Opnieuw throws the transcript away and returns focus to the microphone; Annuleren sends nothing', async () => {
    const calls = mockFetch(() => []);
    render(<PushToTalk provider={fakeMic()} />);
    let btn = await press();
    await releaseMic(btn);
    fireEvent.click(screen.getByRole('button', { name: 'Opnieuw' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.getByText(/opnieuw ingedrukt/)).toHaveAttribute('role', 'status');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /Ingedrukt houden/ })));
    btn = await press();
    await releaseMic(btn);
    fireEvent.click(screen.getByRole('button', { name: 'Annuleren' }));
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(calls.some((c) => c.url === '/api/command')).toBe(false);
  });

  it('unclear speech must be checked or edited before Bevestigen works', async () => {
    const calls = mockFetch((url) => (url === '/api/command' ? { run: { id: 'r' }, reply: 'Oké.', needsConfirmation: false } : []));
    render(<PushToTalk provider={fakeMic({ heard: 'stuur het bericht naar Sanne', confidence: 0.41 })} />);
    const btn = await press();
    await releaseMic(btn);
    expect(screen.getByRole('alert')).toHaveTextContent('niet zeker');
    expect(screen.getByRole('alert')).toHaveTextContent('41%');
    const confirm = screen.getByRole('button', { name: 'Bevestigen' });
    expect(confirm).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: 'De tekst klopt' }));
    expect(confirm).toBeEnabled();
    fireEvent.click(confirm);
    await screen.findByText('Oké.');
    expect(calls.find((c) => c.url === '/api/command')?.body).toMatchObject({ speech: { confidence: 0.41, edited: false, checked: true } });
  });

  it('shows a clear error when microphone permission is denied, and never starts listening', async () => {
    mockFetch(() => []);
    const mic = fakeMic({ prepare: async () => Promise.reject(new Error(MIC_DENIED)) });
    render(<PushToTalk provider={mic} />);
    await press();
    expect(await screen.findByRole('alert')).toHaveTextContent('Chrome mag je microfoon niet gebruiken');
    expect(mic.listening()).toBe(false);
  });

  it('the press that triggers the permission prompt does not record', async () => {
    mockFetch(() => []);
    const mic = fakeMic({ prepare: async () => 'granted_now' });
    render(<PushToTalk provider={mic} />);
    await press();
    expect(await screen.findByText(/Microfoon toegestaan/)).toBeInTheDocument();
    expect(mic.listening()).toBe(false);
  });

  it('reads an answer aloud on request and keeps no text history when that is turned off', async () => {
    const calls = mockFetch((url) => (url === '/api/command' ? { run: { id: 'r' }, reply: 'Je hebt drie taken vandaag.', needsConfirmation: false } : []));
    const mic = fakeMic();
    render(<PushToTalk provider={mic} />);
    fireEvent.click(screen.getByRole('checkbox', { name: /automatisch voorlezen/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Tekst van gesprekken bewaren/ }));
    const btn = await press();
    await releaseMic(btn);
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));
    await screen.findByText('Je hebt drie taken vandaag.');
    expect(mic.spoken).toEqual([]);
    expect(calls.some((c) => c.url === '/api/voice/turns' && c.body)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Voorlezen' }));
    expect(mic.spoken).toEqual(['Je hebt drie taken vandaag.']);
  });
});

describe('BrowserVoiceProvider', () => {
  it('splits long answers into sentence chunks for Chrome', () => {
    const chunks = speechChunks('Eerste zin. ' + 'Woord '.repeat(60) + '. Laatste zin!', 120);
    expect(chunks[0]).toBe('Eerste zin.');
    expect(chunks.every((c) => c.length <= 120)).toBe(true);
    expect(chunks.at(-1)).toBe('Laatste zin!');
  });

  it('prefers a local voice for the chosen language', () => {
    const v = (lang: string, localService: boolean, name: string) => ({ lang, localService, name }) as SpeechSynthesisVoice;
    expect(pickVoice([v('en-US', true, 'a'), v('nl-NL', false, 'net'), v('nl-NL', true, 'Xander')], 'nl-NL')?.name).toBe('Xander');
    expect(pickVoice([v('en-US', true, 'a')], 'nl-NL')).toBeUndefined();
  });

  it('reports denied permission without opening the microphone', async () => {
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, permissions: { query: async () => ({ state: 'denied' }) }, mediaDevices: { getUserMedia } });
    await expect(new BrowserVoiceProvider().prepare()).rejects.toThrow('Chrome mag je microfoon niet gebruiken');
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('asks once on the first press and closes the stream at once', async () => {
    const stop = vi.fn();
    vi.stubGlobal('navigator', { ...navigator, permissions: { query: async () => ({ state: 'prompt' }) }, mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) } });
    await expect(new BrowserVoiceProvider().prepare()).resolves.toBe('granted_now');
    expect(stop).toHaveBeenCalled();
  });

  it('keeps one recording while held when Chrome ends recognition during a pause, and stops on release', () => {
    const instances: FakeRec[] = [];
    class FakeRec {
      lang = '';
      continuous = false;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      constructor() {
        instances.push(this);
      }
      start() {}
      stop() {
        this.onend?.();
      }
      abort() {}
    }
    vi.stubGlobal('webkitSpeechRecognition', FakeRec);
    const onFinal = vi.fn();
    const p = new BrowserVoiceProvider();
    p.startListening({ onPartial: () => undefined, onFinal, onError: () => undefined });
    instances[0].onresult!({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'maak een taak', confidence: 0.9 } }] });
    instances[0].onerror!({ error: 'no-speech' });
    instances[0].onend!(); // Chrome stops by itself during a pause
    expect(instances).toHaveLength(2);
    instances[1].onresult!({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'voor morgen', confidence: 0.8 } }] });
    p.stopListening();
    expect(onFinal).toHaveBeenCalledWith('maak een taak voor morgen', { confidence: expect.closeTo(0.85, 5) });
    expect(instances).toHaveLength(2);
  });
});
